(() => {
  'use strict';
  const CR = (window.CR = window.CR || {});

  const ICONS = {
    clawd(sz = 20) {
      const h = Math.round((sz * 8) / 12);
      return `<svg width="${sz}" height="${h}" viewBox="0 0 12 8" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg">
        <rect x="2" y="0" width="8" height="6" fill="#D97757"/>
        <rect x="0" y="2" width="2" height="2" fill="#D97757"/>
        <rect x="10" y="2" width="2" height="2" fill="#D97757"/>
        <rect x="3" y="1" width="1" height="1" fill="#000000"/>
        <rect x="8" y="1" width="1" height="1" fill="#000000"/>
        <rect x="2" y="6" width="1" height="2" fill="#D97757"/>
        <rect x="4" y="6" width="1" height="2" fill="#D97757"/>
        <rect x="7" y="6" width="1" height="2" fill="#D97757"/>
        <rect x="9" y="6" width="1" height="2" fill="#D97757"/>
      </svg>`;
    },
    policeCap(sz = 20) {
      return `<svg width="${sz}" height="${sz}" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M3 10L12 5L21 10L19 15H5L3 10Z" fill="#1e3a8a" stroke="#60a5fa" stroke-width="1.5" stroke-linejoin="round"/>
        <rect x="5" y="14" width="14" height="2.2" fill="#fbbf24"/>
        <path d="M4 16.5C4 16.5 7 19.5 12 19.5C17 19.5 20 16.5 20 16.5L18.5 15.8H5.5L4 16.5Z" fill="#090d16" stroke="#38bdf8" stroke-width="1"/>
        <polygon points="12,7.2 13.4,10.2 12,12.2 10.6,10.2" fill="#fbbf24"/>
        <rect x="6" y="10.2" width="2.5" height="1.2" rx="0.5" fill="#ef4444"/>
        <rect x="15.5" y="10.2" width="2.5" height="1.2" rx="0.5" fill="#3b82f6"/>
      </svg>`;
    },
    ram(sz = 18) {
      return `<svg width="${sz}" height="${sz}" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
        <rect x="2" y="6" width="20" height="10" rx="1.5" fill="#065f46" stroke="#34d399" stroke-width="1.5"/>
        <rect x="3" y="6.8" width="18" height="2" rx="0.5" fill="#22d3ee"/>
        <rect x="4" y="10.2" width="3" height="3.5" fill="#090d16"/>
        <rect x="8.5" y="10.2" width="3" height="3.5" fill="#090d16"/>
        <rect x="13" y="10.2" width="3" height="3.5" fill="#090d16"/>
        <rect x="17.5" y="10.2" width="2.5" height="3.5" fill="#090d16"/>
        <path d="M4 16.5V19M7 16.5V19M10 16.5V19M14 16.5V19M17 16.5V19M20 16.5V19" stroke="#fbbf24" stroke-width="1.6" stroke-linecap="round"/>
      </svg>`;
    },
    gpu(sz = 18) {
      return `<svg width="${sz}" height="${sz}" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
        <rect x="2" y="6" width="20" height="11" rx="2" fill="#1e293b" stroke="#fbbf24" stroke-width="1.6"/>
        <circle cx="6.5" cy="11.5" r="2.3" stroke="#22d3ee" stroke-width="1.4"/>
        <circle cx="12" cy="11.5" r="2.3" stroke="#22d3ee" stroke-width="1.4"/>
        <circle cx="17.5" cy="11.5" r="2.3" stroke="#22d3ee" stroke-width="1.4"/>
        <circle cx="6.5" cy="11.5" r="0.7" fill="#fbbf24"/>
        <circle cx="12" cy="11.5" r="0.7" fill="#fbbf24"/>
        <circle cx="17.5" cy="11.5" r="0.7" fill="#fbbf24"/>
        <rect x="5" y="17.5" width="11" height="2" rx="0.5" fill="#fbbf24"/>
      </svg>`;
    },
    ssd(sz = 20) {
      return `<svg width="${sz}" height="${sz}" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
        <rect x="2" y="7" width="19" height="10" rx="2" fill="#0f172a" stroke="#22d3ee" stroke-width="1.6"/>
        <path d="M6 9.5H16M6 12H16M6 14.5H16" stroke="#38bdf8" stroke-width="1.3" stroke-linecap="round"/>
        <rect x="18" y="8.5" width="2.2" height="7" fill="#fbbf24"/>
        <path d="M2 10H0.5M2 14H0.5" stroke="#D97757" stroke-width="2" stroke-linecap="round"/>
      </svg>`;
    },
    scooter(sz = 18) {
      return `<svg width="${sz}" height="${sz}" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M15 5H18.5L16.5 14H6.5L4.5 16.5H19" stroke="#f472b6" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
        <rect x="6" y="13.5" width="9" height="2.4" rx="1" fill="#22d3ee"/>
        <circle cx="6.5" cy="18.5" r="2.2" fill="#0f172a" stroke="#fbbf24" stroke-width="1.6"/>
        <circle cx="17.5" cy="18.5" r="2.2" fill="#0f172a" stroke="#fbbf24" stroke-width="1.6"/>
        <path d="M2 15H4.5M1.5 17.5H3.5" stroke="#38bdf8" stroke-width="1.6" stroke-linecap="round"/>
      </svg>`;
    },
    jetpack(sz = 18) {
      return `<svg width="${sz}" height="${sz}" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
        <rect x="5" y="4" width="5.5" height="11" rx="2.5" fill="#1e293b" stroke="#D97757" stroke-width="1.6"/>
        <rect x="13.5" y="4" width="5.5" height="11" rx="2.5" fill="#1e293b" stroke="#D97757" stroke-width="1.6"/>
        <rect x="10.5" y="7.5" width="3" height="4" fill="#38bdf8"/>
        <path d="M7.7 15.5L6.2 21L7.7 19.2L9.2 21L7.7 15.5Z" fill="#fbbf24"/>
        <path d="M16.3 15.5L14.8 21L16.3 19.2L17.8 21L16.3 15.5Z" fill="#22d3ee"/>
      </svg>`;
    },
    booster(sz = 18) {
      return `<svg width="${sz}" height="${sz}" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
        <polygon points="12,2 15,8 21.5,9 16.8,13.6 18,20 12,17 6,20 7.2,13.6 2.5,9 9,8" fill="rgba(251,191,36,0.22)" stroke="#fbbf24" stroke-width="1.7" stroke-linejoin="round"/>
        <path d="M12 7V15M9 10L12 7L15 10" stroke="#fef08a" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>`;
    },
    mysteryBox(sz = 18) {
      return `<svg width="${sz}" height="${sz}" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
        <rect x="3" y="4" width="18" height="16" rx="3" fill="#4c1d95" stroke="#c084fc" stroke-width="1.8"/>
        <path d="M3 10H21" stroke="#fbbf24" stroke-width="1.6"/>
        <path d="M9.6 8.6C9.6 7.2 10.7 6.3 12.1 6.3C13.5 6.3 14.5 7.2 14.5 8.4C14.5 9.5 13.7 10 12.6 10.6C12 11 11.9 11.4 11.9 12.3" stroke="#fef08a" stroke-width="1.9" stroke-linecap="round"/>
        <circle cx="11.9" cy="15.7" r="1.2" fill="#fef08a"/>
      </svg>`;
    },
    magnet(sz = 16) {
      return `<svg width="${sz}" height="${sz}" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M6 4V13C6 16.3137 8.68629 19 12 19C15.3137 19 18 16.3137 18 13V4" stroke="#34d399" stroke-width="3.2" stroke-linecap="round"/>
        <rect x="4.4" y="3" width="3.2" height="3.5" fill="#e2e8f0"/>
        <rect x="16.4" y="3" width="3.2" height="3.5" fill="#e2e8f0"/>
        <path d="M9.5 2.5C10.8 1.5 13.2 1.5 14.5 2.5" stroke="#22d3ee" stroke-width="1.5" stroke-linecap="round"/>
      </svg>`;
    },
    overclock(sz = 16) {
      return `<svg width="${sz}" height="${sz}" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
        <polygon points="13,2 4,14 11,14 9,22 20,10 13,10" fill="#fbbf24" stroke="#fef08a" stroke-width="1.2" stroke-linejoin="round"/>
      </svg>`;
    },
    siren(sz = 18) {
      return `<svg width="${sz}" height="${sz}" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
        <rect x="3" y="11" width="9" height="6" rx="1.5" fill="#ef4444"/>
        <rect x="12" y="11" width="9" height="6" rx="1.5" fill="#3b82f6"/>
        <rect x="2" y="17" width="20" height="2.5" rx="1" fill="#94a3b8"/>
        <path d="M7 8V5M12 7V4M17 8V5" stroke="#fde047" stroke-width="1.8" stroke-linecap="round"/>
      </svg>`;
    },
    drone(sz = 18) {
      return `<svg width="${sz}" height="${sz}" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
        <line x1="3" y1="7" x2="9" y2="7" stroke="#22d3ee" stroke-width="2" stroke-linecap="round"/>
        <line x1="15" y1="7" x2="21" y2="7" stroke="#22d3ee" stroke-width="2" stroke-linecap="round"/>
        <path d="M6 7V11L10 13H14L18 11V7" stroke="#090d16" stroke-width="2" stroke-linejoin="round"/>
        <rect x="8" y="11" width="8" height="5" rx="1.5" fill="#090d16" stroke="#22d3ee" stroke-width="1.4"/>
        <circle cx="12" cy="13.5" r="1.4" fill="#ef4444"/>
      </svg>`;
    },
    cuffs(sz = 16) {
      return `<svg width="${sz}" height="${sz}" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="7" cy="14" r="4.5" stroke="#38bdf8" stroke-width="2.2"/>
        <circle cx="17" cy="14" r="4.5" stroke="#38bdf8" stroke-width="2.2"/>
        <path d="M9.5 10L12 8L14.5 10" stroke="#fbbf24" stroke-width="2" stroke-linecap="round"/>
      </svg>`;
    },
    shield(sz = 18) {
      return `<svg width="${sz}" height="${sz}" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M12 2L20 6V12C20 17 16.5 20.5 12 22C7.5 20.5 4 17 4 12V6L12 2Z" fill="rgba(34,211,238,0.22)" stroke="#22d3ee" stroke-width="2" stroke-linejoin="round"/>
        <path d="M9 12L11 14L15.5 9.5" stroke="#34d399" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>`;
    },
    gfx(sz = 16) {
      return `<svg width="${sz}" height="${sz}" viewBox="0 0 24 24" fill="none" stroke="#22d3ee" stroke-width="2.2" stroke-linecap="round" xmlns="http://www.w3.org/2000/svg">
        <line x1="4" y1="6" x2="20" y2="6"/><circle cx="9" cy="6" r="2.2" fill="#080e1d"/>
        <line x1="4" y1="12" x2="20" y2="12"/><circle cx="16" cy="12" r="2.2" fill="#080e1d"/>
        <line x1="4" y1="18" x2="20" y2="18"/><circle cx="11" cy="18" r="2.2" fill="#080e1d"/>
      </svg>`;
    },
    sun(sz = 14) {
      return `<svg width="${sz}" height="${sz}" viewBox="0 0 24 24" fill="none" stroke="#fbbf24" stroke-width="2" stroke-linecap="round" xmlns="http://www.w3.org/2000/svg">
        <circle cx="12" cy="12" r="4.5" fill="rgba(251,191,36,0.28)"/>
        <path d="M12 2V4.5M12 19.5V22M4.9 4.9L6.7 6.7M17.3 17.3L19.1 19.1M2 12H4.5M19.5 12H22M4.9 19.1L6.7 17.3M17.3 6.7L19.1 4.9"/>
      </svg>`;
    },
    play(sz = 14) {
      return `<svg width="${sz}" height="${sz}" viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg"><polygon points="6,4 20,12 6,20"/></svg>`;
    },
    pause(sz = 15) {
      return `<svg width="${sz}" height="${sz}" viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg"><rect x="5" y="4" width="5" height="16" rx="1"/><rect x="14" y="4" width="5" height="16" rx="1"/></svg>`;
    },
    restart(sz = 15) {
      return `<svg width="${sz}" height="${sz}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" xmlns="http://www.w3.org/2000/svg"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><polyline points="3 3 3 8 8 8"/></svg>`;
    },
    menu(sz = 14) {
      return `<svg width="${sz}" height="${sz}" viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>`;
    },
    soundOn(sz = 15) {
      return `<svg width="${sz}" height="${sz}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" xmlns="http://www.w3.org/2000/svg"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="currentColor"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M19 5a9.5 9.5 0 0 1 0 14"/></svg>`;
    },
    soundOff(sz = 15) {
      return `<svg width="${sz}" height="${sz}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" xmlns="http://www.w3.org/2000/svg"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="currentColor"/><line x1="23" y1="9" x2="17" y2="15" stroke="#f43f5e"/><line x1="17" y1="9" x2="23" y2="15" stroke="#f43f5e"/></svg>`;
    },
    shop(sz = 15) {
      return `<svg width="${sz}" height="${sz}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" xmlns="http://www.w3.org/2000/svg"><circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M2 3h3l2.4 11.5a2 2 0 0 0 2 1.5h8.8a2 2 0 0 0 2-1.6L22 7H6"/></svg>`;
    },
    camera(sz = 14) {
      return `<svg width="${sz}" height="${sz}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" xmlns="http://www.w3.org/2000/svg"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>`;
    },
    trophy(sz = 14) {
      return `<svg width="${sz}" height="${sz}" viewBox="0 0 24 24" fill="none" stroke="#22d3ee" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" xmlns="http://www.w3.org/2000/svg"><path d="M6 4h12v5a6 6 0 0 1-12 0V4z" fill="rgba(34,211,238,0.2)"/><path d="M6 6H3v2a3 3 0 0 0 3 3"/><path d="M18 6h3v2a3 3 0 0 1-3 3"/><line x1="12" y1="15" x2="12" y2="20"/><line x1="8" y1="20" x2="16" y2="20"/></svg>`;
    },
    swap(sz = 15) {
      return `<svg width="${sz}" height="${sz}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" xmlns="http://www.w3.org/2000/svg"><polyline points="17 2 21 6 17 10"/><path d="M3 6h18"/><polyline points="7 22 3 18 7 14"/><path d="M21 18H3"/></svg>`;
    },
    fullscreenEnter(sz = 15) {
      return `<svg width="${sz}" height="${sz}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" xmlns="http://www.w3.org/2000/svg">
        <polyline points="15 3 21 3 21 9"/>
        <polyline points="9 21 3 21 3 15"/>
        <line x1="21" y1="3" x2="14" y2="10"/>
        <line x1="3" y1="21" x2="10" y2="14"/>
      </svg>`;
    },
    fullscreenExit(sz = 15) {
      return `<svg width="${sz}" height="${sz}" viewBox="0 0 24 24" fill="none" stroke="#22d3ee" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" xmlns="http://www.w3.org/2000/svg">
        <polyline points="4 14 10 14 10 20"/>
        <polyline points="20 10 14 10 14 4"/>
        <line x1="14" y1="10" x2="21" y2="3"/>
        <line x1="3" y1="21" x2="10" y2="14"/>
      </svg>`;
    },
    music(sz = 16) {
      return `<svg width="${sz}" height="${sz}" viewBox="0 0 24 24" fill="none" stroke="#34d399" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" xmlns="http://www.w3.org/2000/svg">
        <path d="M9 18V5l12-2v13"/>
        <circle cx="6" cy="18" r="3" fill="rgba(52,211,153,0.28)"/>
        <circle cx="18" cy="16" r="3" fill="rgba(52,211,153,0.28)"/>
      </svg>`;
    },
    mic(sz = 16) {
      return `<svg width="${sz}" height="${sz}" viewBox="0 0 24 24" fill="none" stroke="#fbbf24" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" xmlns="http://www.w3.org/2000/svg">
        <rect x="9" y="2" width="6" height="12" rx="3" fill="rgba(251,191,36,0.25)"/>
        <path d="M5 10v2a7 7 0 0 0 14 0v-2"/>
        <line x1="12" y1="19" x2="12" y2="22"/>
        <line x1="8" y1="22" x2="16" y2="22"/>
      </svg>`;
    }
  };

  function setIcon(el, key, size = 16) {
    if (el && ICONS[key]) el.innerHTML = ICONS[key](size);
  }

  function hydrateIcons() {
    document.querySelectorAll('[data-ico]').forEach(el => {
      setIcon(el, el.getAttribute('data-ico'), parseInt(el.getAttribute('data-size') || '16', 10));
    });
  }

  CR.ICONS = ICONS;
  CR.setIcon = setIcon;
  CR.hydrateIcons = hydrateIcons;
  hydrateIcons();
})();
