import type { StaffDetails } from './types';

export const emptyDetails: StaffDetails = { birthDate: null, gender: '', address: '', marital: '', familySize: null, emergency: '' };
export const genders = [{ value: 'male', label: 'Эрэгтэй' }, { value: 'female', label: 'Эмэгтэй' }] as const;
export const maritals = [
  { value: 'single', label: 'Ганц бие' }, { value: 'married', label: 'Гэр бүлтэй' },
  { value: 'divorced', label: 'Салсан' }, { value: 'widowed', label: 'Бэлэвсэн' },
] as const;

/** «Овог Нэр»: сүүлийн үг нь нэр, өмнөх нь овог. */
export function splitName(fullName: string) {
  const words = fullName.trim().split(/\s+/);
  return { firstName: words.pop() ?? '', lastName: words.join(' ') };
}

/** '1998.05.12', '1998-5-12', '19980512' → '1998-05-12'. Буруу бол null. */
export function parseDate(text: string) {
  const m = text.trim().match(/^(\d{4})[-./ ]?(\d{1,2})[-./ ]?(\d{1,2})$/);
  if (!m) return null;
  const [year, month, day] = m.slice(1).map(Number);
  const date = new Date(year, month - 1, day);
  if (date.getMonth() !== month - 1 || date.getDate() !== day) return null;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function ageOf(birthDate: string, now = new Date()) {
  const [year, month, day] = birthDate.split('-').map(Number);
  const hadBirthday = now.getMonth() + 1 > month || (now.getMonth() + 1 === month && now.getDate() >= day);
  return now.getFullYear() - year - (hadBirthday ? 0 : 1);
}
