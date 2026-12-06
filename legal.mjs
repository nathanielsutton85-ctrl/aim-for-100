// SPDX-License-Identifier: MIT
const sections={
  'Terms of Service':'terms','Privacy Policy':'privacy','Subscription and Refund Policy':'billing',
  'Acceptable Use':'acceptable-use','Copyright and Takedown':'copyright','Accessibility':'accessibility',
  'AI and Teacher Review':'ai','Cookies and Sessions':'cookies','Contact and Requests':'contact',
  'Open-Source Code and Branding':'open-source',
};
const escape=value=>String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));

export function policyText(markdown,noncommercial=false){
  if(!noncommercial)return markdown;
  return markdown.split(/(?=^## )/m)
    .filter(section=>!/^## Subscription and Refund Policy\r?\n/.test(section))
    .join('')
    .replace('The payment provider handles sandbox checkout.','Checkout and payments are disabled on this noncommercial pilot.')
    .replace(' and attempts to close the sandbox billing account first','');
}

export function legalPage(markdown,email){
  const blocks=markdown.trim().split(/\r?\n\s*\r?\n/);
  const content=[];
  const topics=[];
  for(const block of blocks){
    const heading=block.match(/^## (.+)$/);
    if(heading&&Object.hasOwn(sections,heading[1])){
      const name=heading[1],id=sections[name];
      topics.push('<li><a href="#'+id+'">'+escape(name)+'</a></li>');
      content.push('<h2 id="'+id+'">'+escape(name)+'</h2>');
      continue;
    }
    if(!block.startsWith('#'))content.push('<p>'+escape(block)+'</p>');
  }
  const contact=/^[a-zA-Z0-9._+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(email||'')?
    '<p><a href="mailto:'+escape(email)+'">'+escape(email)+'</a></p>':'';
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Policies · Aim for 100</title><link rel="stylesheet" href="/studio.css"></head><body><main class="legal"><header><a href="/">Aim for 100</a></header><h1>Policies</h1><div class="legal-grid"><nav aria-label="Policies"><ul>'+
    topics.join('')+'</ul></nav><article>'+content.join('')+contact+'</article></div></main></body></html>';
}
