export const zar = cents => `R ${(Number(cents||0)/100).toLocaleString('en-ZA',{minimumFractionDigits:2,maximumFractionDigits:2})}`;
export const dateTime = value => value ? new Date(value).toLocaleString('en-ZA',{dateStyle:'medium',timeStyle:'short'}) : '—';
