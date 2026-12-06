// SPDX-License-Identifier: MIT
import {languages,modes,templates} from './catalog.mjs';
export class Problem extends Error {
  constructor(status,code){super(code);this.status=status;this.code=code;}
}
export function clean(value,max,required=true) {
  if(typeof value!=='string' || value.length>max || (required && !value.trim()) ||
    /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(value)) throw new Problem(400,'invalid');
  return value.trim();
}
export const samples = {
  en:{topic:'Percentages',notes:'Percent means out of 100. To find 25 percent of 80, divide 80 by 4. The answer is 20. Check: What is 50 percent of 80? The answer is 40.',objectives:'Find a percentage of a quantity.'},
  he:{topic:'אחוזים',notes:'אחוז פירושו חלק מתוך מאה. כדי למצוא 25 אחוז מתוך 80, מחלקים את 80 בארבע. התוצאה היא 20. בדיקה: כמה הם 50 אחוז מתוך 80? התשובה היא 40.',objectives:'לחשב אחוז מתוך כמות.'},
  fr:{topic:'Les pourcentages',notes:'Un pourcentage exprime une part sur cent. Pour trouver 25 pour cent de 80, on divise 80 par quatre. Le résultat est 20. Quel est 50 pour cent de 80 ? La réponse est 40.',objectives:'Calculer un pourcentage d’une quantité.'},
  ar:{topic:'النسب المئوية',notes:'النسبة المئوية جزء من مئة. لإيجاد 25 بالمئة من 80، نقسم 80 على أربعة. الناتج هو 20. ما قيمة 50 بالمئة من 80؟ الإجابة هي 40.',objectives:'حساب نسبة مئوية من كمية.'},
};
const labels={
  en:['Key idea','Example','Quick check','What do you remember about','Explain the idea in your own words.','Explain this topic in one sentence.'],
  he:['רעיון מרכזי','דוגמה','בדיקה קצרה','מה אתם זוכרים על','הסבירו את הרעיון במילים שלכם.','הסבירו את הנושא במשפט אחד.'],
  fr:['Idée principale','Exemple','Question rapide','Que retenez-vous sur','Expliquez cette idée avec vos mots.','Expliquez ce sujet en une phrase.'],
  ar:['الفكرة الأساسية','مثال','مراجعة سريعة','ماذا تتذكر عن','اشرح الفكرة بكلماتك.','اشرح الموضوع في جملة واحدة.'],
};
const sampleItems={
  en:[['100 equal parts','Percent'],['Start with 80','Divide by 4','Get 20'],['25 percent','20 out of 80'],['50 percent','80 total'],['Start with 80','Divide by 2','Get 40']],
  he:[['100 חלקים שווים','אחוזים'],['מתחילים ב־80','מחלקים ב־4','מקבלים 20'],['25 אחוז','20 מתוך 80'],['50 אחוז','80 בסך הכול'],['מתחילים ב־80','מחלקים ב־2','מקבלים 40']],
  fr:[['100 parts égales','Pourcentage'],['Partir de 80','Diviser par 4','Obtenir 20'],['25 pour cent','20 sur 80'],['50 pour cent','80 au total'],['Partir de 80','Diviser par 2','Obtenir 40']],
  ar:[['100 جزء متساوٍ','النسبة المئوية'],['ابدأ بالعدد 80','اقسم على 4','الناتج 20'],['25 بالمئة','20 من 80'],['50 بالمئة','المجموع 80'],['ابدأ بالعدد 80','اقسم على 2','الناتج 40']],
};
export function draft(input){
  const lang=input.lang;
  const mode=modes.find(item=>item.id===input.mode);
  if(!Object.hasOwn(languages,lang)||!mode||!/^([1-9]|1[0-2])$/.test(input.grade)) throw new Problem(400,'invalid');
  const topic=clean(input.topic,100,false);
  const notes=clean(input.notes,4800,false);
  if(!topic&&!notes) throw new Problem(400,'invalid');
  const objectives=clean(input.objectives,400,false);
  const base=topic||Array.from(notes).slice(0,58).join('');
  const terms=labels[lang];
  const supplied=notes||(samples[lang].topic.toLowerCase()===base.toLowerCase()?samples[lang].notes:'')||objectives;
  const sentences=[...new Intl.Segmenter(lang,{granularity:'sentence'}).segment(supplied)].map(x=>x.segment.trim()).filter(Boolean);
  const budget=Math.floor((mode.seconds-1)* (lang==='ar'||lang==='he'?2:2.4));
  const scenes=[];
  let words=0;
  for(const sentence of sentences){
    const count=sentence.split(/\s+/u).length;
    if(sentence.length>560||words+count>budget||scenes.length>=9) break;
    const index=scenes.length;
    const sampleVisuals=['100%','80 ÷ 4 = 20','20','50% × 80 = ?','80 ÷ 2 = 40'];
    scenes.push({title:index===0?base:sentence.endsWith('?')||sentence.endsWith('؟')?terms[2]:terms[1],
      narration:sentence,template:index===0?'diagram':index%3===0?'comparison':'worked',
      visual:supplied===samples[lang].notes?sampleVisuals[index]||'':'',
      items:supplied===samples[lang].notes?sampleItems[lang][index]||[]:[]});
    words+=count;
  }
  const needsMaterial=scenes.length===0;
  if(needsMaterial) scenes.push({title:base,narration:terms[5],template:'diagram',visual:''});
  if(mode.seconds>=40&&words+12<budget&&!scenes.some(scene=>/[?؟]/u.test(scene.narration))){
    scenes.push({title:terms[2],narration:terms[3]+' '+base+(lang==='ar'?'؟ ':'? ')+terms[4],template:'comparison',visual:''});
  }
  return {title:base,lang,mode:mode.id,grade:input.grade,objectives,scenes,needsMaterial};
}
export function validateProject(input){
  if(!input||!Object.hasOwn(languages,input.lang)||!modes.some(x=>x.id===input.mode)||
    !/^([1-9]|1[0-2])$/.test(input.grade)||!Array.isArray(input.scenes)||input.scenes.length<1||input.scenes.length>12) throw new Problem(400,'invalid');
  return {title:clean(input.title,100),lang:input.lang,mode:input.mode,grade:input.grade,
    objectives:clean(input.objectives,400,false),scenes:input.scenes.map(scene=>{
      if(!scene||!templates.includes(scene.template)) throw new Problem(400,'invalid');
      const items=scene.items??[];
      if(!Array.isArray(items)||items.length>(scene.template==='comparison'?2:4))throw new Problem(400,'invalid');
      return {title:clean(scene.title,100),narration:clean(scene.narration,560),template:scene.template,visual:clean(scene.visual??'',90,false),
        items:items.map(item=>clean(item,34))};
    })};
}
