// SPDX-License-Identifier: MIT
import { createHmac,timingSafeEqual } from 'node:crypto';
import {plans} from './catalog.mjs';
import {now,one,run,tx} from './db.mjs';
import {Problem} from './lessons.mjs';

const version='2024-06-20';
const allowedEvents=new Set(['invoice.paid','invoice.payment_failed','customer.subscription.updated','customer.subscription.deleted','checkout.session.expired']);
export function billing(config,db,fetcher=fetch){
  const key=config.STRIPE_SECRET_KEY||'';
  const secret=config.STRIPE_WEBHOOK_SECRET||'';
  if(key&&!/^sk_test_/.test(key))throw Error('Only Stripe sandbox keys are accepted.');
  const enabled=Boolean(key&&secret.startsWith('whsec_'));
  const eventLocks=new Map();
  async function sequence(customer,work){
    const previous=eventLocks.get(customer)||Promise.resolve();
    const upcoming=previous.catch(()=>{}).then(work);
    eventLocks.set(customer,upcoming);
    try{return await upcoming;}
    finally{if(eventLocks.get(customer)===upcoming)eventLocks.delete(customer);}
  }
  async function stripe(path,method='GET',data={},idempotency){
    if(!enabled)throw new Problem(503,'billingUnavailable');
    let response;
    try{
      response=await fetcher('https://api.stripe.com/v1/'+path,{method,signal:AbortSignal.timeout(15000),headers:{
        Authorization:'Bearer '+key,'Stripe-Version':version,...(method==='POST'?{'Content-Type':'application/x-www-form-urlencoded'}:{}),
        ...(idempotency?{'Idempotency-Key':idempotency}:{})},body:method==='POST'?new URLSearchParams(data):undefined});
    }catch{throw new Problem(502,'billingUnavailable');}
    const value=await response.json();
    if(!response.ok||value.livemode===true)throw new Problem(502,'billingUnavailable');
    return value;
  }
  async function checkout(user,plan){
    if(!Object.hasOwn(plans,plan))throw new Problem(400,'invalid');
    if(!enabled)throw new Problem(503,'billingUnavailable');
    if(one(db,`SELECT 1 FROM subscriptions WHERE owner=? AND stripe_id IS NOT NULL
      AND status NOT IN ('canceled','incomplete_expired')`,user.id))throw new Problem(409,'manageSubscription');
    const stamp=now();
    if(!run(db,`INSERT INTO leases VALUES(?,?) ON CONFLICT(owner) DO UPDATE SET until=excluded.until WHERE until<=?`,user.id,stamp+1900,stamp).changes)throw new Problem(409,'checkoutPending');
    let customer=user.customer;
    try{
      if(!customer){
        customer=(await stripe('customers','POST',{email:user.email,'metadata[teacher_id]':user.id},'teacher-'+user.id)).id;
        run(db,'UPDATE teachers SET customer=? WHERE id=? AND deleted IS NULL',customer,user.id);
      }
      const listing=await stripe('subscriptions?status=all&limit=100&customer='+encodeURIComponent(customer));
      if(listing.data.some(sub=>!['canceled','incomplete_expired'].includes(sub.status)))throw new Problem(409,'manageSubscription');
      const session=await stripe('checkout/sessions','POST',{
        mode:'subscription',customer,client_reference_id:user.id,expires_at:String(stamp+1860),
        success_url:config.PUBLIC_ORIGIN+'/?page=billing',cancel_url:config.PUBLIC_ORIGIN+'/?page=billing',
        'subscription_data[metadata][plan]':plan,
        'line_items[0][price_data][currency]':'usd',
        'line_items[0][price_data][product_data][name]':'Aim for 100 '+plan,
        'line_items[0][price_data][unit_amount]':String(plans[plan].cents),
        'line_items[0][price_data][recurring][interval]':'month','line_items[0][quantity]':'1',
      });
      return session.url;
    }catch(error){if(error.code==='manageSubscription')run(db,'DELETE FROM leases WHERE owner=?',user.id);throw error;}
  }
  async function cancel(user,immediate=false){
    if(immediate&&user.customer){
      const open=await stripe('checkout/sessions?status=open&limit=100&customer='+encodeURIComponent(user.customer));
      for(const item of open.data)await stripe('checkout/sessions/'+stripeId(item.id)+ '/expire','POST');
      const listing=await stripe('subscriptions?status=all&limit=100&customer='+encodeURIComponent(user.customer));
      for(const item of listing.data.filter(s=>!['canceled','incomplete_expired'].includes(s.status)))await stripe('subscriptions/'+stripeId(item.id),'DELETE');
      await stripe('customers/'+stripeId(user.customer),'DELETE');
      return;
    }
    const row=one(db,'SELECT stripe_id FROM subscriptions WHERE owner=?',user.id);
    if(row?.stripe_id){
      const sub=await stripe('subscriptions/'+stripeId(row.stripe_id),'POST',{cancel_at_period_end:'true'});
      run(db,'UPDATE subscriptions SET cancel=? WHERE owner=?',Number(sub.cancel_at_period_end),user.id);
    }
  }
  async function event(raw,signature){
    if(!enabled)throw new Problem(503,'billingUnavailable');
    const evt=verifyEvent(raw,signature,secret);
    if(!allowedEvents.has(evt.type))return;
    const item=evt.data.object;
    if(!item.customer)return;
    const customer=stripeId(item.customer);
    return sequence(customer,()=>recordEvent(evt,item,customer));
  }
  async function recordEvent(evt,item,customer){
    if(one(db,'SELECT 1 FROM events WHERE id=?',evt.id))return;
    const teacher=one(db,'SELECT id FROM teachers WHERE customer=? AND deleted IS NULL',customer);
    if(!teacher)return;
    const id=teacher.id;
    let sub,invoice;
    if(evt.type!=='checkout.session.expired'){
      const subId=evt.type.startsWith('invoice.')?item.subscription:item.id;
      if(!subId)return;
      // Read the current subscription and current invoice. An older delivery must not roll back paid access.
      sub=await stripe('subscriptions/'+stripeId(subId)+'?expand[]=latest_invoice');
      invoice=sub.latest_invoice;
      if(sub.customer!==customer)throw new Problem(400,'invalid');
    }
    return tx(db,()=>{
      if(!one(db,'SELECT id FROM teachers WHERE id=? AND deleted IS NULL',id))return;
      if(!run(db,'INSERT OR IGNORE INTO events VALUES(?,?)',evt.id,evt.created).changes)return;
      if(evt.type==='checkout.session.expired'){run(db,'DELETE FROM leases WHERE owner=? AND until<=?',id,item.expires_at+40);return;}
      recordSnapshot(db,id,sub,invoice,evt.type.startsWith('invoice.')?item:null);
      if(sub.status==='active')run(db,'DELETE FROM leases WHERE owner=?',id);
    });
  }
  return {enabled,checkout,cancel,event};
}
function stripeId(value){
  if(typeof value!=='string'||! /^[A-Za-z0-9_]{3,160}$/.test(value))throw new Problem(400,'invalid');
  return value;
}
export function verifyEvent(raw,signature,secret,time=now()){
  const entries=String(signature||'').split(',');
  const stamp=Number(entries.find(x=>x.startsWith('t='))?.slice(2));
  const mac=createHmac('sha256',secret).update(String(stamp)+'.').update(raw).digest();
  if(!Number.isSafeInteger(stamp)||Math.abs(time-stamp)>300||!entries.some(entry=>{
    const candidate=entry.slice(3);
    return entry.startsWith('v1=')&&/^[a-f0-9]{64}$/i.test(candidate)&&timingSafeEqual(mac,Buffer.from(candidate,'hex'));
  }))throw new Problem(400,'signature');
  let event;
  try{event=JSON.parse(raw);}catch{throw new Problem(400,'invalid');}
  if(event.livemode!==false||typeof event.type!=='string'||!event.data?.object||!Number.isSafeInteger(event.created))throw new Problem(400,'invalid');
  stripeId(event.id);
  return event;
}
export function recordSnapshot(db,owner,sub,invoice,eventInvoice){
  const plan=sub.metadata?.plan;
  const price=sub.items?.data?.[0]?.price;
  const valid=Object.hasOwn(plans,plan)&&sub.items?.data?.length===1&&sub.items.data[0].quantity===1&&price?.currency==='usd'&&price?.unit_amount===plans[plan].cents&&price?.recurring?.interval==='month';
  for(const item of [eventInvoice,invoice]){
    if(item&&item.id&&typeof item.created==='number'){
      run(db,`INSERT INTO invoices VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET cents=excluded.cents,
        status=CASE WHEN invoices.status='paid' THEN 'paid' ELSE excluded.status END`,item.id,owner,item.created,item.amount_paid||0,item.status||'open');
    }
  }
  const row=one(db,'SELECT stripe_id,starts FROM subscriptions WHERE owner=?',owner);
  if(row&&row.stripe_id!==sub.id&&row.starts>=(sub.current_period_start||0))return;
  if(row&&row.stripe_id===sub.id&&sub.current_period_start&&row.starts>sub.current_period_start)return;
  const paid=valid&&sub.status==='active'&&invoice?.paid===true&&invoice?.status==='paid'&&invoice.subscription===sub.id&&
    invoice.currency==='usd'&&invoice.amount_paid>=plans[plan].cents&&invoice.lines?.data?.some(line=>
      line.period?.start===sub.current_period_start&&line.period?.end===sub.current_period_end&&line.price?.unit_amount===plans[plan].cents);
  run(db,`INSERT INTO subscriptions VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(owner) DO UPDATE SET stripe_id=excluded.stripe_id,
    status=excluded.status,plan=excluded.plan,starts=excluded.starts,ends=excluded.ends,cancel=excluded.cancel,invoice=excluded.invoice`,
    owner,sub.id,paid?'active':sub.status==='active'?'awaiting_payment':sub.status,valid?plan:null,sub.current_period_start||null,sub.current_period_end||null,
    Number(Boolean(sub.cancel_at_period_end)),invoice?.id||null);
}
