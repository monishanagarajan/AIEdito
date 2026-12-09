import * as fabric from "fabric";

export const CANVAS_PRESETS = [
  { id: "instagram-post", name: "Instagram Post", width: 1080, height: 1080, category: "Social Media", icon: "Instagram" },
  { id: "instagram-story", name: "Instagram Story", width: 1080, height: 1920, category: "Social Media", icon: "Smartphone" },
  { id: "youtube-thumb", name: "YouTube Thumbnail", width: 1280, height: 720, category: "Social Media", icon: "Youtube" },
  { id: "presentation", name: "Presentation (16:9)", width: 1920, height: 1080, category: "Marketing", icon: "Presentation" },
  { id: "poster", name: "Poster", width: 1200, height: 1800, category: "Print", icon: "FileText" },
  { id: "flyer", name: "Flyer (Letter)", width: 1275, height: 1650, category: "Print", icon: "FileSpreadsheet" },
  { id: "business-card", name: "Business Card", width: 1050, height: 600, category: "Print", icon: "CreditCard" },
  { id: "a4", name: "A4 Document", width: 1240, height: 1754, category: "Print", icon: "File" },
  { id: "banner", name: "Web Banner", width: 1200, height: 400, category: "Marketing", icon: "Layout" },
  { id: "custom", name: "Custom Dimensions", width: 1000, height: 1000, category: "Custom", icon: "Sliders" }
];

export const GOOGLE_FONTS = [
  "Arial",
  "Inter",
  "Roboto",
  "Montserrat",
  "Fredoka",
  "Poppins",
  "Rubik",
  "DM Sans",
  "Playfair Display",
  "Oswald",
  "Merriweather",
  "Lora",
  "Dancing Script",
  "Pacifico",
  "Caveat",
  "Cinzel",
  "Bebas Neue",
  "Great Vibes",
  "Raleway",
  "Lato",
  "Anton",
  "Courier New",
  "Georgia",
  "Impact",
  "Times New Roman",
  "Trebuchet MS",
  "Verdana"
];

export const FONT_PAIRINGS = [
  {
    name: "Modern & Clean",
    headingFont: "Montserrat",
    bodyFont: "Inter",
    tag: "Tech / SaaS"
  },
  {
    name: "Elegant & Editorial",
    headingFont: "Playfair Display",
    bodyFont: "Lato",
    tag: "Luxury / Fashion"
  },
  {
    name: "Bold Impact",
    headingFont: "Bebas Neue",
    bodyFont: "Roboto",
    tag: "Sports / Posters"
  },
  {
    name: "Warm & Friendly",
    headingFont: "Poppins",
    bodyFont: "Raleway",
    tag: "Lifestyle / Creative"
  },
  {
    name: "Classic Heritage",
    headingFont: "Cinzel",
    bodyFont: "Georgia",
    tag: "Formal / Real Estate"
  }
];

export const COLOR_PALETTES = [
  {
    name: "Vibrant Sunset",
    colors: ["#FF5E7E", "#FF9966", "#FFD166", "#06D6A0", "#118AB2"]
  },
  {
    name: "Deep Ocean",
    colors: ["#03045E", "#023E8A", "#0077B6", "#0096C7", "#00B4D8"]
  },
  {
    name: "Luxury Gold",
    colors: ["#1B1B1B", "#2D2D2D", "#D4AF37", "#F3E5AB", "#FFFFFF"]
  },
  {
    name: "Pastel Dream",
    colors: ["#FFB5A7", "#FCD5CE", "#F8EDEB", "#F9DCC4", "#FEC89A"]
  },
  {
    name: "Cyber Neon",
    colors: ["#080708", "#3772FF", "#DF2935", "#FDCA40", "#E6E8E6"]
  },
  {
    name: "Forest Nature",
    colors: ["#2B4C3F", "#3B6E59", "#7BAE7F", "#D8E2DC", "#FFE5D9"]
  }
];

/**
 * Creates a star polygon with given points and radii
 */
export function createStarPoints(points = 5, outerRadius = 50, innerRadius = 25) {
  const step = Math.PI / points;
  const result = [];
  let angle = -Math.PI / 2;

  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outerRadius : innerRadius;
    result.push({
      x: outerRadius + r * Math.cos(angle),
      y: outerRadius + r * Math.sin(angle)
    });
    angle += step;
  }
  return result;
}

/**
 * Creates SVG arrow path
 */
export function createArrowPath(width = 120, height = 40) {
  const headW = height;
  const shaftH = height * 0.4;
  const shaftY = (height - shaftH) / 2;
  const shaftW = width - headW;

  return `M 0 ${shaftY} L ${shaftW} ${shaftY} L ${shaftW} 0 L ${width} ${height / 2} L ${shaftW} ${height} L ${shaftW} ${shaftY + shaftH} L 0 ${shaftY + shaftH} Z`;
}

/**
 * Generates speech bubble SVG path
 */
export function createSpeechBubblePath(width = 150, height = 100, radius = 12) {
  const tailW = 20;
  const tailH = 20;
  const bodyH = height - tailH;
  return `M ${radius} 0 L ${width - radius} 0 Q ${width} 0 ${width} ${radius} L ${width} ${bodyH - radius} Q ${width} ${bodyH} ${width - radius} ${bodyH} L ${radius + 40} ${bodyH} L ${radius + 15} ${height} L ${radius + 25} ${bodyH} L ${radius} ${bodyH} Q 0 ${bodyH} 0 ${bodyH - radius} L 0 ${radius} Q 0 0 ${radius} 0 Z`;
}
