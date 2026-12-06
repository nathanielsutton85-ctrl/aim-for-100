// SPDX-License-Identifier: MIT
export const modes = [
  ['aes1','AES 1',20], ['agrentum1','Agrentum 1',40], ['aurum1','Aurum 1',60],
  ['aurum2','Aurum 2',120], ['aurum3','Aurum 3',180], ['aurum4','Aurum 4',240],
].map(([id,name,seconds]) => ({id,name,seconds}));
export const plans = Object.fromEntries([
  ['Explore',200,10,3,0,0,0,0], ['Plus',750,25,8,2,0,0,0],
  ['Pro',800,35,12,3,2,0,0], ['Premium',2000,100,30,8,5,2,0],
  ['Complete',5000,300,80,20,12,6,2],
].map(([name,cents,...counts]) => [name,{name,cents,quotas:Object.fromEntries(modes.map((mode,i)=>[mode.id,counts[i]]))}]));
export const languages = {en:'English',he:'עברית',fr:'Français',ar:'العربية'};
export const templates = ['diagram','timeline','comparison','worked'];
