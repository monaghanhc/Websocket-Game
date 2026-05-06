export function starterSkinFor(classType: string): string {
  if (classType === "archer") return "skin_archer_green";
  if (classType === "mage") return "skin_mage_arcane";
  if (classType === "healer") return "skin_healer_sun";
  return "skin_knight_iron";
}
