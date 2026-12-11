export function sanitizePlainText(
  value: string | null | undefined,
  maxLength = 2000,
): string | null {
  if (value === null || value === undefined) return null;
  const trimmed = String(value)
    .replace(/<\s*script[^>]*>[\s\S]*?<\s*\/\s*script\s*>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/\u0000/g, '')
    .trim();
  if (!trimmed) return null;
  return trimmed.slice(0, maxLength);
}

export function escapeHtml(input: string | number | null | undefined): string {
  if (input === null || input === undefined) return '';
  return String(input)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const BD_PHONE_RE = /^(?:\+?880|0)1[3-9]\d{8}$/;

export function normalizeBangladeshPhone(input: string): string {
  const cleaned = input.replace(/[\s()-]/g, '').trim();
  if (cleaned.startsWith('+880')) return `0${cleaned.slice(4)}`;
  if (cleaned.startsWith('880') && cleaned.length === 13) return `0${cleaned.slice(3)}`;
  return cleaned;
}

export function isValidBangladeshPhone(input: string): boolean {
  const cleaned = input.replace(/[\s()-]/g, '').trim();
  return BD_PHONE_RE.test(cleaned);
}

export const BANGLADESH_DIVISIONS = [
  'Dhaka',
  'Chattogram',
  'Rajshahi',
  'Khulna',
  'Barishal',
  'Sylhet',
  'Rangpur',
  'Mymensingh',
] as const;

export const BANGLADESH_DISTRICTS = [
  'Cumilla',
  'Dhaka',
  'Chattogram',
  'Gazipur',
  'Narayanganj',
  'Feni',
  'Noakhali',
  'Brahmanbaria',
  'Chandpur',
  'Lakshmipur',
  'Cox\'s Bazar',
  'Sylhet',
  'Moulvibazar',
  'Habiganj',
  'Sunamganj',
  'Rajshahi',
  'Bogura',
  'Pabna',
  'Natore',
  'Sirajganj',
  'Naogaon',
  'Chapainawabganj',
  'Joypurhat',
  'Khulna',
  'Jashore',
  'Kushtia',
  'Satkhira',
  'Bagerhat',
  'Jhenaidah',
  'Chuadanga',
  'Meherpur',
  'Magura',
  'Narail',
  'Barishal',
  'Patuakhali',
  'Bhola',
  'Pirojpur',
  'Barguna',
  'Jhalokati',
  'Rangpur',
  'Dinajpur',
  'Thakurgaon',
  'Panchagarh',
  'Nilphamari',
  'Lalmonirhat',
  'Kurigram',
  'Gaibandha',
  'Mymensingh',
  'Jamalpur',
  'Netrokona',
  'Sherpur',
  'Tangail',
  'Kishoreganj',
  'Narsingdi',
  'Manikganj',
  'Munshiganj',
  'Faridpur',
  'Gopalganj',
  'Madaripur',
  'Shariatpur',
  'Rajbari',
  'Bandarban',
  'Rangamati',
  'Khagrachhari',
] as const;
