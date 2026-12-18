/** Simple line icons drawn for Wishbrick (24px grid, currentColor). */
type P = { className?: string; size?: number };
const base = (size = 22) => ({ width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2.2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true });

export const IconMenu = ({ className, size }: P) => (<svg {...base(size)} className={className}><path d="M4 7h16M4 12h16M4 17h16" /></svg>);
export const IconBag = ({ className, size }: P) => (<svg {...base(size)} className={className}><path d="M5 8h14l-1.2 11.2a2 2 0 0 1-2 1.8H8.2a2 2 0 0 1-2-1.8z" /><path d="M9 10V7a3 3 0 0 1 6 0v3" /></svg>);
/** A shop front with a striped awning: the online store. */
export const IconStore = ({ className, size }: P) => (<svg {...base(size)} className={className}><path d="M4 9.5 5.5 4h13L20 9.5" /><path d="M4 9.5a2.67 2.67 0 0 0 5.33 0 2.67 2.67 0 0 0 5.34 0 2.67 2.67 0 0 0 5.33 0" /><path d="M5.5 12.5V20h13v-7.5" /><path d="M10 20v-4.5h4V20" /></svg>);
export const IconUser = ({ className, size }: P) => (<svg {...base(size)} className={className}><circle cx="12" cy="8.5" r="3.8" /><path d="M4.5 20.5c1.2-3.6 4-5.5 7.5-5.5s6.3 1.9 7.5 5.5" /></svg>);
export const IconSearch = ({ className, size }: P) => (<svg {...base(size)} className={className}><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></svg>);
export const IconPlus = ({ className, size }: P) => (<svg {...base(size)} className={className}><path d="M12 5v14M5 12h14" /></svg>);
export const IconMic = ({ className, size }: P) => (<svg {...base(size)} className={className}><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" /></svg>);
export const IconArrowUp = ({ className, size }: P) => (<svg {...base(size)} className={className}><path d="M12 19V5M6 11l6-6 6 6" /></svg>);
export const IconClose = ({ className, size }: P) => (<svg {...base(size)} className={className}><path d="M6 6l12 12M18 6 6 18" /></svg>);
export const IconCheck = ({ className, size }: P) => (<svg {...base(size)} className={className}><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>);
export const IconCamera = ({ className, size }: P) => (<svg {...base(size)} className={className}><path d="M4 8.5A2.5 2.5 0 0 1 6.5 6h1.8l1.5-2h4.4l1.5 2h1.8A2.5 2.5 0 0 1 20 8.5v8a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 16.5z" /><circle cx="12" cy="12.5" r="3.5" /></svg>);
export const IconPencil = ({ className, size }: P) => (<svg {...base(size)} className={className}><path d="M4 20h4L19 9l-4-4L4 16z" /><path d="m13.5 6.5 4 4" /></svg>);
export const IconHeart = ({ className, size }: P) => (<svg {...base(size)} className={className}><path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z" /></svg>);
export const IconGrid = ({ className, size }: P) => (<svg {...base(size)} className={className}><rect x="4" y="4" width="7" height="7" rx="1.8" /><rect x="13" y="4" width="7" height="7" rx="1.8" /><rect x="4" y="13" width="7" height="7" rx="1.8" /><rect x="13" y="13" width="7" height="7" rx="1.8" /></svg>);
export const IconBricks = ({ className, size }: P) => (<svg {...base(size)} className={className}><rect x="3.5" y="10" width="17" height="9.5" rx="2" /><path d="M7 10V7.5h4V10M13 10V7.5h4V10" /></svg>);
export const IconGift = ({ className, size }: P) => (<svg {...base(size)} className={className}><rect x="4" y="9" width="16" height="11" rx="2" /><path d="M3.5 9h17M12 9v11M12 9c-1.5-3.5-5.5-4-5.5-1.5S10 9 12 9zm0 0c1.5-3.5 5.5-4 5.5-1.5S14 9 12 9z" /></svg>);
export const IconFigure = ({ className, size }: P) => (<svg {...base(size)} className={className}><rect x="9" y="2.5" width="6" height="5.5" rx="1.6" /><path d="M7.5 9.5h9l1.5 6h-2.2M7.5 9.5 6 15.5h2.2M8.5 9.5v6h7v-6M9 15.5v6M15 15.5v6M12 15.5v6" /></svg>);
export const IconGamepad = ({ className, size }: P) => (<svg {...base(size)} className={className}><path d="M7 8.5h10a4 4 0 0 1 3.9 4.9l-.9 3.9a2.2 2.2 0 0 1-3.8 1l-2-2.3h-4.4l-2 2.3a2.2 2.2 0 0 1-3.8-1l-.9-3.9A4 4 0 0 1 7 8.5z" /><path d="M8.5 11.5v3M7 13h3M15.5 12.2h.01M17 14h.01" /></svg>);
