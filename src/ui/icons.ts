/**
 * Offline-safe Vault-Tec inline SVG icon system.
 * Replaces system emojis with crisp, uniform geometric vector icons
 * inspired by the Vault-Tec Crafting Terminal aesthetic.
 */

const ICONS = {
  bolt: '<path d="M13 2L4.5 13h6l-1.5 9L19.5 10h-6l2-8z"/>',
  utensils: '<path d="M7 2v8a2 2 0 0 1-1.5 1.94V22h-2V11.94A2 2 0 0 1 2 10V2h1.5v6h1V2h1.5v6h1V2H7zm9 0c1.9 0 3 2.4 3 5.5 0 2.6-.8 4.4-2 5V22h-2V12.5c-1.2-.6-2-2.4-2-5C13 4.4 14.1 2 16 2z"/>',
  droplet: '<path d="M12 2.5C12 2.5 5 10 5 15a7 7 0 0 0 14 0c0-5-7-12.5-7-12.5zm0 16.5a4 4 0 0 1-4-4c0-.5.4-1 1-1s1 .4 1 1a2 2 0 0 0 2 2c.6 0 1 .4 1 1s-.4 1-1 1z"/>',
  coins: '<path d="M12 3c-4.4 0-8 1.5-8 3.5v2C4 10.5 7.6 12 12 12s8-1.5 8-3.5v-2C20 4.5 16.4 3 12 3zm0 11c-3.9 0-7.1-1.1-8-2.6v3.1C4 16.5 7.6 18 12 18s8-1.5 8-3.5v-3.1c-.9 1.5-4.1 2.6-8 2.6zm0 5.5c-3.9 0-7.1-1.1-8-2.6V19c0 2 3.6 3.5 8 3.5s8-1.5 8-3.5v-2.1c-.9 1.5-4.1 2.6-8 2.6z"/>',
  users: '<path d="M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm0 2c-3.9 0-7 2-7 4.5V20h14v-2.5c0-2.5-3.1-4.5-7-4.5zm7.5-2a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm1.5 2.2c1.2.9 2 2.2 2 3.8V20h3v-2.3c0-2-2.2-3.7-5-4.5z"/>',
  user: '<path d="M12 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9zm0 2c-4.4 0-8 2.2-8 5v2h16v-2c0-2.8-3.6-5-8-5z"/>',
  smile: '<path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm-3.5 7a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3zm7 0a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3zM12 17.8c-2.6 0-4.8-1.5-5.6-3.7l1.8-.8c.6 1.5 2.1 2.5 3.8 2.5s3.2-1 3.8-2.5l1.8.8c-.8 2.2-3 3.7-5.6 3.7z"/>',
  radiation: '<path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 3a7 7 0 0 1 6.1 3.5l-3.9 2.2a2.5 2.5 0 0 0-2.2-1.2V5zm0 5.5a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3zM5.9 8.5A7 7 0 0 1 12 5v4.5a2.5 2.5 0 0 0-2.2 1.2L5.9 8.5zM12 19a7 7 0 0 1-6.1-3.5l3.9-2.2a2.5 2.5 0 0 0 4.4 0l3.9 2.2A7 7 0 0 1 12 19z"/>',
  syringe: '<path d="M20.7 3.3a1 1 0 0 0-1.4 0l-1.6 1.6-1.4-1.4-1.4 1.4 1.1 1.1-8.5 8.5-1.1-1.1L5 14.8l1.1 1.1-3.8 3.8 1.4 1.4 3.8-3.8 1.1 1.1 1.4-1.4-1.1-1.1 8.5-8.5 1.1 1.1 1.4-1.4-1.4-1.4 1.6-1.6a1 1 0 0 0 0-1.4zM9.2 14.6L7.4 12.8l1.8-1.8 1.8 1.8-1.8 1.8z"/>',
  medkit: '<path d="M9 3h6a2 2 0 0 1 2 2v2h3a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h3V5a2 2 0 0 1 2-2zm0 4h6V5H9v2zm2 3v3H8v2h3v3h2v-3h3v-2h-3v-3h-2z"/>',
  sun: '<path d="M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zm-1-5h2v3h-2V2zm0 17h2v3h-2v-3zM2 11h3v2H2v-2zm17 0h3v2h-3v-2zM4.2 5.6l1.4-1.4 2.1 2.1-1.4 1.4-2.1-2.1zm12.1 12.1l1.4-1.4 2.1 2.1-1.4 1.4-2.1-2.1zM19.8 5.6l-2.1 2.1-1.4-1.4 2.1-2.1 1.4 1.4zM7.7 17.7l-2.1 2.1-1.4-1.4 2.1-2.1 1.4 1.4z"/>',
  sunrise: '<path d="M11 3h2v4h-2V3zm-6.4 3.6l1.4-1.4 2.2 2.2-1.4 1.4-2.2-2.2zm14.8 0l-2.2 2.2-1.4-1.4 2.2-2.2 1.4 1.4zM12 10a5 5 0 0 1 5 5H7a5 5 0 0 1 5-5zm-10 7h20v2H2v-2zm3 3h14v2H5v-2z"/>',
  sunset: '<path d="M12 9a5 5 0 0 1 5 5H7a5 5 0 0 1 5-5zm-10 7h20v2H2v-2zm4 3h12v2H6v-2zM11 4h2v3h-2V4zm-6 3.5l1.4-1.4 1.9 1.9-1.4 1.4L5 7.5zm14 0l-1.9 1.9-1.4-1.4 1.9-1.9 1.4 1.4z"/>',
  moon: '<path d="M14.5 2.5a9.5 9.5 0 1 0 7 15.8A7.8 7.8 0 0 1 11.2 4.1a9.4 9.4 0 0 1 3.3-1.6z"/>',
  clock: '<path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm1 10.6l3.8 2.2-1 1.7L11 13.7V7h2v5.6z"/>',
  hammer: '<path d="M14.7 3.3l6 6-2.1 2.1-1.9-1.9L9.8 16.4l1.1 1.1-1.4 1.4-4.4-4.4 1.4-1.4 1.1 1.1 6.9-6.9-1.9-1.9 2.1-2.1zM4 17l3 3-3.5 2.5L1.5 20.5 4 17z"/>',
  wrench: '<path d="M21 6.5a5.5 5.5 0 0 1-7.5 5.1L6.6 18.5a2.1 2.1 0 0 1-3-3l6.9-6.9A5.5 5.5 0 0 1 15.5 2l-2.9 2.9 2.5 2.5L18 4.5a5.4 5.4 0 0 1 3 2z"/>',
  calendar: '<path d="M7 2h2v2h6V2h2v2h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2V2zm12 8H5v10h14V10zM7 12h3v3H7v-3zm5 0h5v3h-5v-3z"/>',
  compass: '<path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm2.4 12.4L8 16l1.6-6.4L16 8l-1.6 6.4zM12 10.8a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4z"/>',
  gift: '<path d="M20 7h-2.2A3 3 0 0 0 15 3c-1.3 0-2.4.8-3 1.9A3.4 3.4 0 0 0 9 3a3 3 0 0 0-2.8 4H4a2 2 0 0 0-2 2v3h9V7h2v5h9V9a2 2 0 0 0-2-2zM9 5a1 1 0 0 1 1 1v1H8a1 1 0 0 1 1-2zm6 0a1 1 0 0 1 1 2h-2V6a1 1 0 0 1 1-1zM3 14v6a2 2 0 0 0 2 2h6v-8H3zm10 0v8h6a2 2 0 0 0 2-2v-6h-8z"/>',
  book: '<path d="M4 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V3zm2 2v12h12V5H6zm2 2h8v2H8V7zm0 4h6v2H8v-2zM6 19h12v1H6v-1z"/>',
  sliders: '<path d="M4 6h8v2H4V6zm10-2h2v6h-2V4zm4 2h2v2h-2V6zM4 11h4v2H4v-2zm6-2h2v6h-2V9zm4 2h6v2h-6v-2zM4 16h10v2H4v-2zm12-2h2v6h-2v-6zm4 2h2v2h-2v-2z"/>',
  map: '<path d="M15 4l-6-2-6 2.5v16l6-2.5 6 2 6-2.5v-16L15 4zm-1 13.7l-4-1.3V5.3l4 1.3v11.1z"/>',
  eye: '<path d="M12 5C6.5 5 2 9.4 1 12c1 2.6 5.5 7 11 7s10-4.4 11-7c-1-2.6-5.5-7-11-7zm0 11.5a4.5 4.5 0 1 1 0-9 4.5 4.5 0 0 1 0 9zm0-7a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z"/>',
  gear: '<path d="M19.1 12.9c.1-.3.1-.6.1-.9s0-.6-.1-.9l2.1-1.6a.5.5 0 0 0 .1-.6l-2-3.5a.5.5 0 0 0-.6-.2l-2.5 1a7 7 0 0 0-1.6-.9l-.4-2.6a.5.5 0 0 0-.5-.4h-4a.5.5 0 0 0-.5.4l-.4 2.6a7 7 0 0 0-1.6.9l-2.5-1a.5.5 0 0 0-.6.2l-2 3.5a.5.5 0 0 0 .1.6l2.1 1.6c-.1.3-.1.6-.1.9s0 .6.1.9l-2.1 1.6a.5.5 0 0 0-.1.6l2 3.5a.5.5 0 0 0 .6.2l2.5-1c.5.4 1 .7 1.6.9l.4 2.6a.5.5 0 0 0 .5.4h4a.5.5 0 0 0 .5-.4l.4-2.6a7 7 0 0 0 1.6-.9l2.5 1a.5.5 0 0 0 .6-.2l2-3.5a.5.5 0 0 0-.1-.6l-2.1-1.6zM12 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7z"/>',
  flask: '<path d="M9 3h6v2h-1v4.4l5.4 8.6A2.5 2.5 0 0 1 17.3 22H6.7a2.5 2.5 0 0 1-2.1-4L10 9.4V5H9V3zm2 7.2L7.2 16h9.6L13 10.2V5h-2v5.2z"/>',
  rotate: '<path d="M12 4V1L7 6l5 5V7a5 5 0 1 1-4.9 6H5a7 7 0 1 0 7-9z"/>',
  volume: '<path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4zM14 3.2v2.1a7 7 0 0 1 0 13.4v2.1a9 9 0 0 0 0-17.6z"/>',
  volumeOff: '<path d="M3 9v6h4l5 5V4L7 9H3zm13.6 3l2.7 2.7-1.4 1.4-2.7-2.7-2.7 2.7-1.4-1.4 2.7-2.7-2.7-2.7 1.4-1.4 2.7 2.7 2.7-2.7 1.4 1.4-2.7 2.7z"/>',
  undo: '<path d="M12.5 8c-2.6 0-5 1-6.9 2.6L3 8v8h8l-3.6-3.6A7 7 0 0 1 19 14l2-.7A9 9 0 0 0 12.5 8z"/>',
  clipboard: '<path d="M9 2h6a1 1 0 0 1 1 1h2a2 2 0 0 1 2 2v15a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h2a1 1 0 0 1 1-1zm0 2v1h6V4H9zm-1 5h8v2H8V9zm0 4h8v2H8v-2zm0 4h5v2H8v-2z"/>',
  alert: '<path d="M12 2L1 21h22L12 2zm1 16h-2v-2h2v2zm0-4h-2V9h2v5z"/>',
  sparkles: '<path d="M12 2l2.2 6.3L20.5 10l-6.3 2.2L12 18.5l-2.2-6.3L3.5 10l6.3-2.2L12 2zm7 12l1 2.8 2.8 1-2.8 1-1 2.8-1-2.8-2.8-1 2.8-1 1-2.8z"/>',
  check: '<path d="M9.5 16.2L4.8 11.5l1.4-1.4 3.3 3.3 8.3-8.3 1.4 1.4-9.7 9.7z"/>',
  video: '<path d="M3 6a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v3l5-3v12l-5-3v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6z"/>',
  cube: '<path d="M12 2L3 7v10l9 5 9-5V7l-9-5zm0 2.3L18.6 8 12 11.7 5.4 8 12 4.3zM5 9.8l6 3.3v6.6l-6-3.3V9.8zm14 6.6l-6 3.3v-6.6l6-3.3v6.6z"/>',
  box: '<path d="M12 2L3 6.5v11L12 22l9-4.5v-11L12 2zm0 2.2L18.2 7 12 10 5.8 7 12 4.2zM5 8.8l6 3v7.6l-6-3V8.8zm14 7.6l-6 3v-7.6l6-3v7.6z"/>',
  truck: '<path d="M3 6h11v9h2l2-3h3v3h-1a2 2 0 1 1-4 0H9a2 2 0 1 1-4 0H3V6zm13 2v3h3.2L18 8h-2zM7 14a1 1 0 1 0 0 2 1 1 0 0 0 0-2zm10 0a1 1 0 1 0 0 2 1 1 0 0 0 0-2z"/>',
  gauge: '<path d="M12 4a10 10 0 0 0-8.7 15h17.4A10 10 0 0 0 12 4zm5.7 5.7l-4.2 5.4a2 2 0 1 1-3.1-2.5l5.4-4.2 1.9 1.3z"/>',
  save: '<path d="M5 3h11l5 5v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zm1 2v5h8V5H6zm6 8a3 3 0 1 0 0 6 3 3 0 0 0 0-6z"/>',
  download: '<path d="M11 3h2v10.2l3.6-3.6L18 11l-6 6-6-6 1.4-1.4 3.6 3.6V3zM4 19h16v2H4v-2z"/>',
  upload: '<path d="M11 17h2V6.8l3.6 3.6L18 9l-6-6-6 6 1.4 1.4 3.6-3.6V17zM4 19h16v2H4v-2z"/>',
  phone: '<path d="M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zm0 3v12h10V5H7zm5 13.5a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4z"/>',
  snowflake: '<path d="M11 2h2v4.6l2.8-2.2 1.2 1.6L13 9v2h2l3-4 1.6 1.2L17.4 11H22v2h-4.6l2.2 2.8-1.6 1.2L15 13h-2v2l4 3-1.2 1.6L13 17.4V22h-2v-4.6l-2.8 2.2-1.2-1.6L11 15v-2H9l-3 4-1.6-1.2L6.6 13H2v-2h4.6L4.4 8.2 6 7l3 4h2V9L7 6l1.2-1.6L11 6.6V2z"/>',
  play: '<path d="M7 4l13 8-13 8V4z"/>',
  pause: '<path d="M6 4h4v16H6V4zm8 0h4v16h-4V4z"/>',
  fastForward: '<path d="M3 5l9 7-9 7V5zm10 0l9 7-9 7V5z"/>',
  flashlight: '<path d="M7 2h10v4l-2 3v11a2 2 0 0 1-2 2h-2a2 2 0 0 1-2-2V9L7 6V2zm5 9a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z"/>',
  bed: '<path d="M2 7h2v7h16v-3a3 3 0 0 0-3-3H11v5H4V7H2zm4 2a2 2 0 1 0 4 0 2 2 0 0 0-4 0zm-4 6h20v4h-2v-2H4v2H2v-4z"/>',
  sofa: '<path d="M5 6a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v4a2 2 0 0 1 2 2v5h-2v2h-2v-2H7v2H5v-2H3v-5a2 2 0 0 1 2-2V6zm2 4h10V6a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v4z"/>',
  dumbbell: '<path d="M4 9H2v6h2v2h3v-4h10v4h3v-2h2V9h-2V7h-3v4H7V7H4v2z"/>',
  radio: '<path d="M20 7h-8.6l5.4-2.7-.9-1.8L6.6 7H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2zm-5 11a4 4 0 1 1 0-8 4 4 0 0 1 0 8zM5 10h4v2H5v-2zm0 4h4v2H5v-2z"/>',
  door: '<path d="M5 2h14v20h-2V4H7v18H5V2zm9.5 9a1.2 1.2 0 1 1 0 2.4 1.2 1.2 0 0 1 0-2.4z"/>',
  elevator: '<path d="M4 3h16a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zm2 4v10h5V7H6zm7 0v10h5V7h-5zm-1.5-2.5L13 6h-2l1.5-1.5z"/>',
  shield: '<path d="M12 2L4 5v6.1C4 16.5 7.4 21.1 12 22c4.6-.9 8-5.5 8-10.9V5l-8-3zm0 2.2l6 2.2v4.7c0 4.2-2.5 7.8-6 8.8V4.2z"/>',
  sword: '<path d="M20.7 3.3l-1 4.2-8.2 8.2 2.1 2.1-1.4 1.4-2.1-2.1-2.8 2.8-2.1-2.1 2.8-2.8-2.1-2.1 1.4-1.4 2.1 2.1 8.2-8.2 4.1-1z"/>',
  gun: '<path d="M2 8h18v3h-2l-.5 2H13l-.7 5H8.5l.8-5H5L4 17H2V8zm18 1h2v1h-2V9z"/>',
  shirt: '<path d="M9 3h6l2 2 4-1 1 5-4 1v11H6V10L2 9l1-5 4 1 2-2z"/>',
  paw: '<path d="M8.5 11A2.2 2.2 0 1 1 8.5 6.6a2.2 2.2 0 0 1 0 4.4zm7 0a2.2 2.2 0 1 1 0-4.4 2.2 2.2 0 0 1 0 4.4zM5.2 14.2a2 2 0 1 1 0-4 2 2 0 0 1 0 4zm13.6 0a2 2 0 1 1 0-4 2 2 0 0 1 0 4zM12 12c2.8 0 5.5 2.7 5.5 5.2 0 1.9-1.5 3.3-3.4 3.3-.8 0-1.5-.3-2.1-.6-.6.3-1.3.6-2.1.6-1.9 0-3.4-1.4-3.4-3.3C6.5 14.7 9.2 12 12 12z"/>',
  star: '<path d="M12 2l3.1 6.3L22 9.3l-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1L12 2z"/>',
  arrowUp: '<path d="M12 4l7 7h-4v9h-6v-9H5l7-7z"/>',
  arrowDown: '<path d="M12 20l-7-7h4V4h6v9h4l-7 7z"/>',
  arrowRight: '<path d="M5 11h10.2l-3.6-3.6L13 6l6 6-6 6-1.4-1.4 3.6-3.6H5v-2z"/>',
  home: '<path d="M12 3l9 8h-3v9h-5v-6h-2v6H6v-9H3l9-8z"/>',
  target: '<path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 3a7 7 0 1 1 0 14 7 7 0 0 1 0-14zm0 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8zm0 2.5a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3z"/>',
  flame: '<path d="M12.5 2s4.5 3.5 4.5 8.5c0 1.4-.4 2.7-1.2 3.7.7-.4 1.2-1.2 1.4-2.2 1.2 1.1 1.8 2.6 1.8 4.2A7 7 0 0 1 5 16c0-4 3-7 5-9-.1 1.8.8 3.2 2 3.7-.3-3.1.5-6.2.5-8.7z"/>',
  pin: '<path d="M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7zm0 9.5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5z"/>',
  trash: '<path d="M9 3h6l1 2h4v2H4V5h4l1-2zm-3 6h12l-1 12a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2L6 9z"/>',
  lock: '<path d="M7 10V7a5 5 0 0 1 10 0v3h1a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h1zm2 0h6V7a3 3 0 0 0-6 0v3z"/>',
  tag: '<path d="M3 11.4V4a1 1 0 0 1 1-1h7.4a1 1 0 0 1 .7.3l8.6 8.6a1 1 0 0 1 0 1.4l-7.4 7.4a1 1 0 0 1-1.4 0L3.3 12.1a1 1 0 0 1-.3-.7zM7.5 9A1.5 1.5 0 1 0 7.5 6a1.5 1.5 0 0 0 0 3z"/>',
  question: '<path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm.8 15h-2v-2h2v2zm1.8-6.4l-.8.9c-.7.7-1 1.3-1 2.5h-2v-.5c0-1.1.4-2.1 1.1-2.8l1.2-1.3A2 2 0 0 0 12 7a2 2 0 0 0-2 2H8a4 4 0 0 1 8 0c0 1-.4 1.9-1.4 2.6z"/>',
  gem: '<path d="M6 3h12l4 6-10 13L2 9l4-6zm.8 2L4.6 8.5h14.8L17.2 5H6.8z"/>',
  bars: '<path d="M3 3h18v2H3V3zm0 16h18v2H3v-2zm2-13h2v12H5V6zm4 0h2v12H9V6zm4 0h2v12h-2V6zm4 0h2v12h-2V6z"/>',
  bath: '<path d="M7 3a2.5 2.5 0 0 1 2.45 2H11v2H8v-.5a.5.5 0 0 0-1 0V11h14v2a5 5 0 0 1-3.5 4.77L18 20h-2l-.4-1.6A5 5 0 0 1 14 18h-4a5 5 0 0 1-1.6.4L8 20H6l.5-2.23A5 5 0 0 1 3 13v-2h2V6.5A3.5 3.5 0 0 1 7 3zm-2 10a3 3 0 0 0 3 3h8a3 3 0 0 0 3-3H5z"/>',
  leaf: '<path d="M17 8C8 10 5.9 16.17 3.82 21.34l1.89.66.95-2.3c.48.17.98.3 1.34.3C19 20 22 3 22 3c-1 2-8 2.25-13 3.25S2 11.5 2 13.5s1.75 3.75 1.75 3.75C7 8 17 8 17 8z"/>',
  crosshair: '<path d="M11 2h2v3.07A7 7 0 0 1 18.93 11H22v2h-3.07A7 7 0 0 1 13 18.93V22h-2v-3.07A7 7 0 0 1 5.07 13H2v-2h3.07A7 7 0 0 1 11 5.07V2zm1 5a5 5 0 1 0 0 10 5 5 0 0 0 0-10zm0 3a2 2 0 1 1 0 4 2 2 0 0 1 0-4z"/>',
  signal: '<path d="M12 10a2 2 0 1 1 0 4 2 2 0 0 1 0-4zm-4.24-2.24l1.42 1.42a4 4 0 0 0 0 5.64l-1.42 1.42a6 6 0 0 1 0-8.48zm8.48 0a6 6 0 0 1 0 8.48l-1.42-1.42a4 4 0 0 0 0-5.64l1.42-1.42zM4.93 4.93l1.41 1.41a8 8 0 0 0 0 11.32l-1.41 1.41a10 10 0 0 1 0-14.14zm14.14 0a10 10 0 0 1 0 14.14l-1.41-1.41a8 8 0 0 0 0-11.32l1.41-1.41z"/>',
  cpu: '<path d="M9 2h2v2h2V2h2v2h2a2 2 0 0 1 2 2v2h2v2h-2v4h2v2h-2v2a2 2 0 0 1-2 2h-2v2h-2v-2h-2v2H9v-2H7a2 2 0 0 1-2-2v-2H3v-2h2v-4H3V8h2V6a2 2 0 0 1 2-2h2V2zm-2 4v12h10V6H7zm2 2h6v8H9V8z"/>',
  recycle: '<path d="M12 3l3.2 5.5-2.6 1.5L11 7.2 8.2 12l-2.6-1.5L9.8 3H12zm6.9 9l2.1 3.6c.4.7-.1 1.6-.9 1.6H15v2.2L11.2 16 15 12.6v2.2h2.7l-1.3-2.2 2.5-.6zM5.2 14.8l2.2 1.3-1.4 2.4h3.5v2H4.2c-.8 0-1.3-.9-.9-1.6l1.9-4.1z"/>',
  factory: '<path d="M2 22V10l6 3V10l6 3V7l8 4v11H2zm4-4h2v-2H6v2zm5 0h2v-2h-2v2zm5 0h2v-2h-2v2zM14 2h3v4h-3V2zm4 0h3v4h-3V2z"/>',
  server: '<path d="M3 3h18v5H3V3zm2 1.5v2h2v-2H5zm4 0v2h8v-2H9zM3 9.5h18v5H3v-5zm2 1.5v2h2v-2H5zm4 0v2h8v-2H9zM3 16h18v5H3v-5zm2 1.5v2h2v-2H5zm4 0v2h8v-2H9z"/>',
  coinBtc: '<path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm1 4v1.2c1.8.3 3 1.4 3 3 0 1.1-.6 2-1.6 2.4 1.3.4 2.1 1.3 2.1 2.7 0 1.8-1.4 3-3.5 3.3V20h-1.6v-1.3H10V20H8.4v-1.4H7v-1.8h1.1V8.2H7V6.4h1.4V5H10v1.4h1.4V5H13v1zm-2.9 2.3v2.9h2.2c.9 0 1.6-.5 1.6-1.4 0-.9-.6-1.5-1.6-1.5h-2.2zm0 4.6v3.2h2.6c1 0 1.7-.6 1.7-1.6s-.7-1.6-1.7-1.6h-2.6z"/>',
  activity: '<path d="M2 13v-2h3.4l2.7-6.5h1.9l2.8 10.1 2-5.6h1.9l1.7 3H22v2h-4.8l-1.3-2.4-2.2 6.1h-1.9L9.1 8.1 6.7 13H2z"/>',
  thermometer: '<path d="M14 14.76V5a2 2 0 1 0-4 0v9.76a4 4 0 1 0 4 0zM12 2a4 4 0 0 1 4 4v7.72a6 6 0 1 1-8 0V6a4 4 0 0 1 4-4zm0 18a2 2 0 0 0 1-3.73V9h-2v7.27A2 2 0 0 0 12 20z"/>',
} as const;

export type VtIconName = keyof typeof ICONS;

export function vtIcon(name: VtIconName | string, cls = ''): string {
  const path = (ICONS as Record<string, string>)[name] || ICONS.cube;
  const extra = cls ? ` ${cls}` : '';
  return `<svg class="vt-ico${extra}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${path}</svg>`;
}

const ROOM_ICON_MAP: Record<string, VtIconName> = {
  door: 'door',
  elevator: 'elevator',
  power: 'bolt',
  water: 'droplet',
  diner: 'utensils',
  quarters: 'bed',
  medbay: 'syringe',
  science: 'radiation',
  gym: 'dumbbell',
  radio: 'radio',
  storage: 'box',
  prison: 'bars',
  bathhouse: 'bath',
  farm: 'leaf',
  armory: 'crosshair',
  recycling: 'recycle',
  workshop: 'factory',
  datacenter: 'server',
  mining: 'coinBtc',
  emergency: 'alert',
  repair: 'wrench',
  hvac: 'snowflake',
};

export function roomIcon(roomType: string, cls = ''): string {
  return vtIcon(ROOM_ICON_MAP[roomType] || 'cube', cls);
}

const PHASE_ICON_MAP: Record<string, VtIconName> = {
  morning: 'sunrise',
  day: 'sun',
  evening: 'sunset',
  night: 'moon',
};

export function phaseIcon(phase: string, cls = ''): string {
  return vtIcon(PHASE_ICON_MAP[phase] || 'sun', cls);
}

const ACTIVITY_ICON_MAP: Record<string, VtIconName> = {
  work: 'hammer',
  eat: 'utensils',
  bathe: 'bath',
  rest: 'sofa',
  sleep: 'bed',
};

export function activityIcon(act: string, cls = ''): string {
  return vtIcon(ACTIVITY_ICON_MAP[act] || 'hammer', cls);
}

export function gearIcon(category: 'weapon' | 'outfit' | 'pet' | 'other', id?: string, cls = ''): string {
  if (category === 'weapon') {
    if (id === 'hammer') return vtIcon('hammer', cls);
    if (id === 'plasma' || id === 'laser') return vtIcon('bolt', cls);
    if (id === 'ellen_shears' || id === 'seele_scythe' || id === 'dark_seele_claw') return vtIcon('sword', cls);
    if (id === 'fist') return vtIcon('shield', cls);
    return vtIcon('gun', cls);
  }
  if (category === 'outfit') {
    if (id === 'power' || id === 'ranger') return vtIcon('shield', cls);
    return vtIcon('shirt', cls);
  }
  if (category === 'pet') return vtIcon('paw', cls);
  if (id === 'coin') return vtIcon('coins', cls);
  if (id === 'watch') return vtIcon('clock', cls);
  if (id === 'charm') return vtIcon('radiation', cls);
  if (id === 'goggles') return vtIcon('eye', cls);
  if (id === 'harmonica') return vtIcon('radio', cls);
  return vtIcon('tag', cls);
}

export function hydrateVaultIcons(root: ParentNode = document): void {
  root.querySelectorAll<HTMLElement>('[data-vt-icon]').forEach(el => {
    const name = el.getAttribute('data-vt-icon') || 'cube';
    const cls = el.getAttribute('data-vt-cls') || '';
    el.innerHTML = vtIcon(name, cls);
    el.classList.add('vt-ico-slot');
  });
}

export const vtIconsApi = {
  icon: vtIcon,
  room: roomIcon,
  phase: phaseIcon,
  activity: activityIcon,
  gear: gearIcon,
  hydrate: hydrateVaultIcons,
};

export type VtIconsApi = typeof vtIconsApi;
