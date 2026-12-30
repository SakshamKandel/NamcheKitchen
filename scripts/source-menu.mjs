import fs from 'node:fs/promises';

export const slug=s=>s.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');

// Shared by the database seed and the read-only outage menu.
export async function sourceMenu(assets) {
 const mappings=[['Spring Roll','Spring Rolls.jpeg'],['Chicken Wings','Chicken Wings.jpeg'],['Garlic Shrimp','Shrimp.jpeg'],['Samosa','Samosa.jpeg'],['Beet Root','Beet Root Salad.jpeg'],['Caesar','Ceasar Salad.jpeg'],['Lentil','Daal.jpeg'],['Hot & Sour','hot and sour soup.jpeg'],['Sukuti','sukuti Sadeko.jpeg'],['Chicken Sadeko','Chicken Sadeko.jpeg'],['Khaja','Chicken Khaja set.jpeg'],['Thukpa','Thupka.jpeg'],['Kothey','Kothe MOMO All Category, Chicken Veg, Buff.jpeg'],['Jhol','ALL Momo\'s Jhol Momo Category Momo Image.jpeg'],['Chilli Momo','All Category Chilli Momo Veg, Buff, Chicken.jpeg'],['Chicken Curry','Chicken Curry.jpeg'],['Mutton','Goat Curry.jpeg'],['Butter Chicken','Butter chicken.jpeg'],['Butter Paneer','butter panner.jpeg'],['Biryani','Chicken Dum Briyani.jpeg'],['Salmon','Himalayn Timur Salmon.jpeg'],['Risotto','Wild Mushroom Risotto.jpeg'],['Jalfrezi','Paneer Jalfrezi.jpeg'],['Fried Rice','Fried Rice.jpeg'],['Hakka','Chicken Chowmin.jpeg'],['Momo and Noodle','Momo Combo.jpeg']];
 const lines=(await fs.readFile('Menus/source-menu-verified.txt','utf8')).split(/[\r\n\v\f]+/).map(s=>s.trim()).filter(Boolean);
 let category='',items=[];
 for(let i=0;i<lines.length;i++) {
  const line=lines[i]; if(line.startsWith('—')) {category=line.replace(/—/g,'').trim().toLowerCase().replace(/\b\w/g,c=>c.toUpperCase());continue;}
  if(line.includes('NAMCHE CATERING'))break;
  if(!line.includes('$')||line.startsWith('Choice of'))continue;
  let name=line.slice(0,line.indexOf('$')).trim(),price=Number(line.match(/\$(\d+)/)?.[1]),note='';
  if(line.startsWith('Fried Rice')){name='Fried Rice';note='Veg $16 · Chicken $18 · Egg $18';}
  if(line.startsWith('Namche Hakka')){name='Namche Hakka Noodle';note='Veg $16 · Chicken $17';}
  if(line.startsWith('Poutine')){name='Poutine (Large)';note='Veg $13 · Chicken $15';}
  if(category==='Nepali Momo')note='Vegetable or chicken · Buffalo +$2';
  if(name.startsWith('Chicken Khaja')){name='Chicken Khaja Set (Traditional Nepali Meal Platter)';price=28;}
  if(name==='Chatpate')name='Chatpate (Nepali Street Food Snack)';
  if(name.startsWith('Thukpa'))name='Thukpa (Veg / Chicken) — Himalayan Noodle Soup';
  const description=(lines[i+1]||'').replace('French fries fries','French fries');
  const mapping=mappings.find(([key])=>name.includes(key));
  items.push({id:slug(name),name,description,category,kind:'food',price,price_note:note,image_id:mapping?assets[mapping[1]]:null,featured:['Jhol Momo','Chicken Khaja Set','Mutton (Goat) Curry','Sukuti Sadeko'].some(s=>name.startsWith(s)),sort_order:items.length});
 }
 const drinkLines=(await fs.readFile('Menus/source-beverages.txt','utf8')).split(/[\r\n\v]+/).map(s=>s.trim()).filter(Boolean);
 const drinkSections={'HOT DRINKS':'Hot Drinks & Traditional Teas','ZERO-PROOF':'Zero-Proof Mocktails','SIGNATURE HIMALAYAN':'Himalayan Cocktails','DOMESTIC, LOCAL':'Beers','WINE SELECTION':'Wines','FINE SPIRITS':'Spirits & Digestifs'};
 const addDrink=(name,description='',price=null,category='Cold Drinks & Juice',note='Dine-in only')=>items.push({id:'drink-'+slug(name),name,description,category,kind:'drink',price,price_note:note,image_id:null,featured:false,sort_order:items.length});
 addDrink('Chilled Canned Beverages & Water','',3,'Cold Drinks & Juice','');addDrink('Seasonal Juice','',5,'Cold Drinks & Juice','');
 let drinkCategory='';
 for(let i=0;i<drinkLines.length;i++) {
  const line=drinkLines[i],section=Object.keys(drinkSections).find(k=>line.startsWith(k));
  if(section){drinkCategory=drinkSections[section];continue;}
  if(!drinkCategory||line==='ALCOHOLIC BEVERAGE'||line.startsWith('★'))continue;
  if(drinkCategory==='Wines'||drinkCategory==='Spirits & Digestifs') {addDrink(line,'',null,drinkCategory);continue;}
  const next=drinkLines[i+1]||''; let description=next; i++;
  if((drinkLines[i+1]||'').startsWith('★'))description+=' '+drinkLines[++i];
  addDrink(line,description,null,drinkCategory);
 }
 return items;
}
