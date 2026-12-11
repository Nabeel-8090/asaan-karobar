export const WHATSAPP_NUMBER_DISPLAY = '+92 312 3849095';
const WHATSAPP_NUMBER_DIGITS = '923123849095';

export function buildWhatsAppUrl(message = 'Hello NEON E-Commerce! I need assistance with my order.') {
  const encoded = message ? `?text=${encodeURIComponent(message)}` : '';
  return `https://wa.me/${WHATSAPP_NUMBER_DIGITS}${encoded}`;
}

export function WhatsAppIcon({ size = 20 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        d="M20.52 3.48A11.82 11.82 0 0 0 12.06 0C5.53 0 .22 5.3.22 11.83c0 2.08.54 4.12 1.58 5.92L0 24l6.43-1.69a11.83 11.83 0 0 0 5.63 1.43h.01c6.53 0 11.84-5.31 11.84-11.84 0-3.16-1.23-6.13-3.39-8.42Zm-8.45 18.26h-.01a9.84 9.84 0 0 1-5.02-1.37l-.36-.21-3.82 1 1.02-3.72-.23-.38a9.83 9.83 0 0 1-1.51-5.23c0-5.43 4.42-9.85 9.85-9.85 2.63 0 5.1 1.03 6.96 2.89a9.78 9.78 0 0 1 2.88 6.96c0 5.43-4.42 9.85-9.85 9.85Zm5.4-7.38c-.3-.15-1.75-.86-2.02-.96-.27-.1-.47-.15-.67.15-.2.3-.77.96-.94 1.16-.17.2-.35.22-.64.08-.3-.15-1.25-.46-2.38-1.47-.88-.78-1.47-1.75-1.64-2.05-.17-.3-.02-.46.13-.6.13-.13.3-.35.44-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.07-.15-.67-1.61-.92-2.21-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.8.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.07 2.88 1.22 3.08.15.2 2.1 3.21 5.09 4.5.71.31 1.27.49 1.7.63.71.23 1.36.2 1.87.12.57-.09 1.75-.72 2-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35Z"
        fill="currentColor"
      />
    </svg>
  );
}

export default function WhatsAppButton() {
  return (
    <a
      href={buildWhatsAppUrl()}
      target="_blank"
      rel="noopener noreferrer"
      className="whatsapp-fab"
      aria-label={`Chat on WhatsApp (${WHATSAPP_NUMBER_DISPLAY})`}
      title={`WhatsApp: ${WHATSAPP_NUMBER_DISPLAY}`}
    >
      <WhatsAppIcon size={20} />
      <span className="whatsapp-fab-label">WhatsApp</span>
    </a>
  );
}
