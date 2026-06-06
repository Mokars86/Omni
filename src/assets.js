/* -------------------------------------------------------------
 * Reusable SVG Icon Assets Registry
 * High-fidelity, scalable vector icons customized for the Omni brand.
 * Includes logo marks, category icons, tabs, search, and action items.
 * ------------------------------------------------------------- */

export const SVG = {
  // Brand Logo Mark — Uses the official Omni icon PNG
  LogoMark: (width = 32, height = 32) => `
    <img src="/omni-icon.png" width="${width}" height="${height}" alt="Omni" style="display:block; object-fit:contain;" />
  `,

  // Full wordmark — Uses the official Omni wordmark PNG
  OmniWordmark: (height = 36) => {
    return `
    <img src="/omni-wordmark.png" height="${height}" alt="Omni" style="display:block; object-fit:contain;" />
    `;
  },

  // Chat/Private tab icon (Message Bubble)
  ChatTab: (strokeColor = 'currentColor') => `
    <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="${strokeColor}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>
    </svg>
  `,

  // Spaces/Community tab icon (Communities Grid / Circle)
  SpacesTab: (strokeColor = 'currentColor') => `
    <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="${strokeColor}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
      <circle cx="12" cy="12" r="10"></circle>
      <line x1="2" y1="12" x2="22" y2="12"></line>
      <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path>
    </svg>
  `,

  // Discover/Public tab icon (Broadcast/Compass/Trend)
  DiscoverTab: (strokeColor = 'currentColor') => `
    <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="${strokeColor}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
      <circle cx="12" cy="12" r="10"></circle>
      <polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"></polygon>
    </svg>
  `,

  // Search Icon
  Search: (strokeColor = 'currentColor') => `
    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="${strokeColor}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
      <circle cx="11" cy="11" r="8"></circle>
      <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
    </svg>
  `,

  // Share Arrow Icon
  Share: (strokeColor = 'currentColor') => `
    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="${strokeColor}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
      <line x1="22" y1="2" x2="11" y2="13"></line>
      <polygon points="22 2 15 22 11 13 2 9 22 2"></polygon>
    </svg>
  `,

  // Heart Icon for Liking
  Heart: (strokeColor = 'currentColor') => `
    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="${strokeColor}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path>
    </svg>
  `,

  // Message Bubble Comments Icon
  Comment: (strokeColor = 'currentColor') => `
    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="${strokeColor}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"></path>
    </svg>
  `,

  // Back Arrow Icon
  Back: (strokeColor = 'currentColor') => `
    <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="${strokeColor}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
      <line x1="19" y1="12" x2="5" y2="12"></line>
      <polyline points="12 19 5 12 12 5"></polyline>
    </svg>
  `,

  // Send Message Icon
  Send: (strokeColor = 'currentColor') => `
    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="${strokeColor}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
      <line x1="22" y1="2" x2="11" y2="13"></line>
      <polygon points="22 2 15 22 11 13 2 9 22 2"></polygon>
    </svg>
  `,

  // Checkmark Icon
  Check: (strokeColor = 'currentColor') => `
    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="${strokeColor}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <polyline points="20 6 9 17 4 12"></polyline>
    </svg>
  `,

  // Double Checkmark for messages
  DoubleCheck: (color = '#3B82F6') => `
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M4 12L9 17L20 6" stroke="${color}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M8 12L11 15L17 9" stroke="${color}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>
  `,

  // WhatsApp Icon
  WhatsApp: (fillColor = 'currentColor') => `
    <svg width="20" height="20" viewBox="0 0 24 24" fill="${fillColor}" xmlns="http://www.w3.org/2000/svg">
      <path fill-rule="evenodd" clip-rule="evenodd" d="M12.004 2C6.48 2 2.002 6.477 2.002 12C2.002 13.824 2.493 15.583 3.424 17.11L2.036 22L7.051 20.732C8.523 21.564 10.231 22.004 12.004 22C17.528 22 22.006 17.523 22.006 12C22.006 6.477 17.528 2 12.004 2ZM17.971 15.659C17.726 16.038 16.711 16.368 16.241 16.417C15.772 16.467 15.204 16.51 13.125 15.688C10.985 14.843 9.479 12.784 9.37 12.64C9.263 12.498 8.487 11.517 8.487 10.505C8.487 9.493 9.028 8.977 9.255 8.753C9.481 8.528 9.854 8.423 10.211 8.423C10.329 8.423 10.437 8.428 10.534 8.432C10.82 8.445 10.963 8.461 11.149 8.887C11.382 9.421 11.95 10.751 12.02 10.887C12.089 11.023 12.158 11.206 12.067 11.382C11.977 11.558 11.901 11.666 11.764 11.817C11.628 11.968 11.472 12.148 11.348 12.28C11.215 12.422 11.066 12.576 11.226 12.839C11.385 13.102 11.93 13.953 12.73 14.634C13.761 15.513 14.613 15.795 14.896 15.908C15.178 16.022 15.344 15.998 15.503 15.827C15.662 15.656 16.19 15.068 16.36 14.832C16.531 14.597 16.7 14.643 16.938 14.729C17.177 14.815 18.455 15.421 18.715 15.545C18.977 15.669 19.149 15.729 19.213 15.836C19.277 15.942 19.277 16.417 18.971 17.159V15.659Z"/>
    </svg>
  `,

  // Category: Accra Tech Hub Custom
  AccraIcon: (strokeColor = 'currentColor') => `
    <svg viewBox="0 0 100 100" width="36" height="36" fill="none">
      <rect x="20" y="20" width="60" height="60" rx="16" stroke="${strokeColor}" stroke-width="8"/>
      <path d="M40,40 H60 V60 H40 Z" fill="${strokeColor}"/>
    </svg>
  `,

  // Category: Soccer Ball
  SoccerIcon: (strokeColor = 'currentColor') => `
    <svg viewBox="0 0 100 100" width="36" height="36" fill="none">
      <circle cx="50" cy="50" r="40" stroke="${strokeColor}" stroke-width="8"/>
      <path d="M50,10 L30,40 H70 Z" fill="${strokeColor}"/>
      <path d="M30,40 L15,70 H45 Z" fill="${strokeColor}"/>
      <path d="M70,40 L85,70 H55 Z" fill="${strokeColor}"/>
      <path d="M45,70 L50,90 H30 Z" fill="${strokeColor}"/>
      <circle cx="50" cy="50" r="10" fill="${strokeColor}"/>
    </svg>
  `,

  // Category: Startups NL (Rocket)
  RocketIcon: (strokeColor = 'currentColor') => `
    <svg viewBox="0 0 100 100" width="36" height="36" fill="none" stroke="${strokeColor}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round">
      <path d="M50,15 C65,30 65,60 65,75 L35,75 C35,60 35,30 50,15 Z" fill="none"/>
      <path d="M35,60 L20,70 L25,80 L35,75"/>
      <path d="M65,60 L80,70 L75,80 L65,75"/>
      <path d="M50,75 L50,90" stroke-width="6"/>
      <circle cx="50" cy="45" r="8" fill="${strokeColor}"/>
    </svg>
  `,

  // Category: Pencil for Creative Graphic Designers
  PencilIcon: (strokeColor = 'currentColor') => `
    <svg viewBox="0 0 100 100" width="36" height="36" fill="none" stroke="${strokeColor}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round">
      <path d="M30,70 L70,30 L60,20 L20,60 Z" />
      <path d="M20,60 L15,85 L40,80 Z" fill="${strokeColor}"/>
      <line x1="55" y1="25" x2="65" y2="35"/>
    </svg>
  `,

  // Settings Gear Icon
  Settings: (strokeColor = 'currentColor') => `
    <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="${strokeColor}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
      <circle cx="12" cy="12" r="3"></circle>
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"></path>
    </svg>
  `
};
