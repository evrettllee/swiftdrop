const MASK_PLACEHOLDER = '***';
const MIN_LENGTH_FOR_EDGE_CHARS = 4;

export function maskEmail(email: string): string {
  const normalized = email.trim();
  const atIndex = normalized.lastIndexOf('@');

  if (atIndex <= 0 || atIndex === normalized.length - 1) {
    return MASK_PLACEHOLDER;
  }

  const localPart = normalized.slice(0, atIndex);
  const domainPart = normalized.slice(atIndex + 1);

  if (localPart.length <= 1) {
    return `${MASK_PLACEHOLDER}@${domainPart}`;
  }

  if (localPart.length < MIN_LENGTH_FOR_EDGE_CHARS) {
    return `${localPart[0]}${MASK_PLACEHOLDER}@${domainPart}`;
  }

  return `${localPart[0]}${MASK_PLACEHOLDER}${localPart[localPart.length - 1]}@${domainPart}`;
}
