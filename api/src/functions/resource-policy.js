// Stable resource names and partition IDs are retained in app.js.
// This module is storage-independent so room rules can be regression tested.
export const capacities=[70,15,31,75,30,20,24,24,30,20,30,100];
export const roomIndex=r=>String(r||'').startsWith('The Melissa Jones Holley')?11:['201','202','202 A','250','255','256','257','258','259','260','261'].indexOf(String(r||'').split(' - ')[0]);
export const officialName=r=>String(r||'').replace('202 - James . Martin','202 - James J. Martin');
export const isUnavailable=r=>[8,10].includes(roomIndex(r));
export const isLegacy=r=>roomIndex(r)===3;
export const isPriorityExcluded=r=>roomIndex(r)===7;
export const capacityFor=r=>capacities[roomIndex(r)];
export const hoursIssue=(r,date,start,end)=>{
 const i=roomIndex(r);
 if(isUnavailable(r))return 'Room '+String(r).split(' - ')[0]+' is unavailable for reservations (no tables or chairs).';
 if(i!==7)return '';
 const dow=new Date(date+'T12:00:00Z').getUTCDay(),weekend=dow===0||dow===6;
 if(start<(weekend?'08:00':'18:00')||end>(weekend?'18:00':'22:00'))return 'Room 258 is available Monday–Friday 6–10 PM and Saturday–Sunday 8 AM–6 PM Eastern.';
 return '';
};
const canonical=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
export const orgKey=s=>{
 const v=canonical(s);
 if(/omega eta omega|ωηω|\boeo\b/.test(v))return 'aka-oeo';
 if(/iota lambda omega|ιλω|\bilo\b/.test(v))return 'aka-ilo';
 if(/alpha kappa alpha|\baka\b|ακα/.test(v))return 'aka-unspecified';
 const groups=[['alpha phi alpha','apa','αφα'],['delta sigma theta','dst','δσθ'],['iota phi theta','ipt','ιφθ'],['kappa alpha psi','kap','καψ'],['omega psi phi','opp','ωψφ'],['phi beta sigma','pbs','φβσ'],['sigma gamma rho','sgr','σγρ'],['zeta phi beta','zpb','ζφβ'],['nphc hc','nphc','nphc hc']];
 for(const [name,short,greek] of groups)if(v===short||v===greek||v.includes(name))return name;
 return v;
};
export const activeBooking=(r,now=Date.now())=>['approved','hold'].includes(String(r.status).toLowerCase())||(String(r.status).toLowerCase()==='pending'&&Date.parse(r.expiresAt)>now);
export function legacyInput(b,admin,resource=b.resource){
 if(!isLegacy(resource))return {seniorActivity:'',legacyAdminExempt:false};
 const seniorActivity=String(b.seniorActivity||'').trim();
 if(seniorActivity.length>2000)throw Error('Senior/retiree activity must be 2,000 characters or fewer.');
 if(!admin){
  if(!seniorActivity)throw Error('Describe the senior/retiree activity planned for the Legacy Lounge.');
  if(b.legacyAcknowledged!==true)throw Error('Acknowledge the Legacy Lounge senior activity and monthly reservation policy.');
  if(!orgKey(b.organization))throw Error('Select your affiliated organization.');
  if(orgKey(b.organization)==='aka-unspecified')throw Error('Select your specific AKA chapter for Legacy Lounge reservations.');
 }
 return {seniorActivity,legacyAdminExempt:admin===true,legacyAcknowledged:admin!==true};
}
export function legacyConflicts(plan,organization,existing,now=Date.now(),excludeIds=new Set()){
 const key=orgKey(organization),used=new Set();
 const sameOrg=r=>{const k=orgKey(r.organization);return k===key||(key.startsWith('aka-')&&k==='aka-unspecified')};
 for(const r of existing)if(isLegacy(r.resource)&&!r.legacyAdminExempt&&activeBooking(r,now)&&sameOrg(r)&&!excludeIds.has(r.rowKey))used.add(String(r.date).slice(0,7));
 const conflicts=[];
 for(const item of [...plan].sort((a,b)=>a.date.localeCompare(b.date))){
  const month=item.date.slice(0,7);
  if(used.has(month))conflicts.push({...item,reason:'Legacy Lounge: this organization already has an active reservation or requested occurrence in '+month+'. One reservation per calendar month.'});
  else used.add(month);
 }
 return conflicts;
}
export const policyWarnings=r=>{
 const result=[];
 const hours=hoursIssue(r.resource,r.date,r.start,r.end);if(hours)result.push(hours);
 const n=Number(r.participants);if(Number.isFinite(n)&&n>capacityFor(r.resource))result.push('Recorded attendance exceeds current room capacity.');
 if(isLegacy(r.resource)&&!r.legacyAdminExempt&&!r.seniorActivity)result.push('Senior/retiree activity not recorded (existing booking).');
 return result;
};
