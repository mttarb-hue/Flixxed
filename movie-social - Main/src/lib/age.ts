export function maxBirthdayForMinimumAge(minAge: number): string {
  const d = new Date();
  d.setFullYear(d.getFullYear() - minAge);
  return d.toISOString().slice(0, 10);
}

export function ageFromBirthday(birthday: string): number | null {
  const born = new Date(birthday);
  if (Number.isNaN(born.getTime())) return null;
  const today = new Date();
  let age = today.getFullYear() - born.getFullYear();
  const monthDiff = today.getMonth() - born.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < born.getDate())) {
    age -= 1;
  }
  return age;
}

export function isAtLeastAge(birthday: string, minAge: number): boolean {
  const age = ageFromBirthday(birthday);
  return age !== null && age >= minAge;
}