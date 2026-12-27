export type Diet="veg"|"nonveg"|"jain"|"eggetarian";
export function isDishEligible(dish:{veg_type:string;jain_friendly:boolean;allergens:string[]},profile:{diet:Diet;allergens:string[]}){
 const allergenSet=new Set((profile.allergens||[]).map(x=>String(x).toLowerCase()));
 const blocked=(dish.allergens||[]).some(x=>allergenSet.has(String(x).toLowerCase()));
 const dietOk=profile.diet==="veg"?dish.veg_type==="veg":profile.diet==="jain"?dish.veg_type==="veg"&&dish.jain_friendly===true:profile.diet==="eggetarian"?dish.veg_type!=="nonveg":true;
 return {eligible:!blocked&&dietOk,reason:blocked?"Allergen restriction":!dietOk?"Dietary restriction":null};
}
