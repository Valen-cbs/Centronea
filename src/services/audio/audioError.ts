export function readAudioError(value: unknown): { name: string; message: string } {
  if (typeof value !== 'object' || value === null) return { name: '', message: '' };
  return {
    name: 'name' in value && typeof value.name === 'string' ? value.name : '',
    message: 'message' in value && typeof value.message === 'string' ? value.message : '',
  };
}
