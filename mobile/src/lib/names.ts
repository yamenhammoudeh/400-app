// Common names for quick guest entry, carried over from the original web app
export const COMMON_NAMES = [
  'Mohammad', 'Ahmad', 'Ali', 'Hassan', 'Hussein', 'Omar', 'Khaled', 'Abdullah', 'Youssef', 'Ibrahim', 'Mahmoud',
  'Mustafa', 'Amir', 'Karim', 'Nour', 'Zain', 'Hamza', 'Bilal', 'Jamal', 'Tariq', 'Rami', 'Sami', 'Fadi', 'Nasser',
  'Samir', 'Walid', 'Hadi', 'Bassam', 'Malik', 'Adel', 'Rashid', 'Marwan', 'Zayd', 'Fahad', 'Imad', 'Kareem',
  'Majid', 'Nabil', 'Osama', 'Qasim', 'Rafiq', 'Salim', 'Tarek', 'Wael', 'Yahya', 'Ziad', 'Yamen', 'Fatima', 'Aisha',
  'Mariam', 'Zainab', 'Layla', 'Sara', 'Nada', 'Hala', 'Rana', 'Dina', 'Amira', 'Reem', 'Maya', 'Lina', 'Noor',
  'Yasmin', 'Rania', 'Huda', 'Salma', 'Jana', 'Lara', 'Tala', 'Joud',
];

export function suggestNames(input: string, limit = 4): string[] {
  const q = input.trim().toLowerCase();
  if (!q) return [];
  return COMMON_NAMES.filter((n) => n.toLowerCase().startsWith(q) && n.toLowerCase() !== q).slice(0, limit);
}
