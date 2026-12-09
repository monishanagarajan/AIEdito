export const TEMPLATES_DATA = [
  // ============================================================
  // 1. POSTERS & FLYERS
  // ============================================================
  {
    id: "tech-conference-poster",
    title: "AI & Future Tech Summit",
    category: "Posters & Flyers",
    dimensions: { width: 1200, height: 1800 },
    backgroundColor: "#0d0f18",
    elements: [
      {
        type: "rect",
        left: 0,
        top: 0,
        width: 1200,
        height: 1800,
        fill: "#0d0f18",
        selectable: false
      },
      {
        type: "circle",
        left: 200,
        top: -150,
        radius: 400,
        fill: "#6366f1",
        opacity: 0.25
      },
      {
        type: "circle",
        left: 600,
        top: 900,
        radius: 350,
        fill: "#a855f7",
        opacity: 0.2
      },
      {
        type: "rect",
        left: 100,
        top: 140,
        width: 240,
        height: 48,
        rx: 24,
        ry: 24,
        fill: "#6366f1"
      },
      {
        type: "textbox",
        text: "GLOBAL TECH 2026",
        left: 125,
        top: 154,
        fontSize: 18,
        fontFamily: "Inter",
        fontWeight: "bold",
        fill: "#ffffff"
      },
      {
        type: "textbox",
        text: "GENERATIVE AI\n& THE FUTURE\nOF DESIGN",
        left: 100,
        top: 250,
        fontSize: 84,
        fontFamily: "Montserrat",
        fontWeight: "bold",
        fill: "#ffffff",
        lineHeight: 1.1
      },
      {
        type: "textbox",
        text: "Join 5,000+ engineers, designers, and innovators exploring neural interfaces, automated creative systems, and intelligent workflows.",
        left: 100,
        top: 600,
        width: 900,
        fontSize: 26,
        fontFamily: "Inter",
        fill: "#94a3b8",
        lineHeight: 1.4
      },
      {
        type: "rect",
        left: 100,
        top: 750,
        width: 1000,
        height: 2,
        fill: "#334155"
      },
      {
        type: "textbox",
        text: "📅 NOV 28-30, 2026   •   📍 SAN FRANCISCO & VIRTUAL",
        left: 100,
        top: 800,
        fontSize: 28,
        fontFamily: "Inter",
        fontWeight: "600",
        fill: "#38bdf8"
      },
      {
        type: "rect",
        left: 100,
        top: 920,
        width: 340,
        height: 72,
        rx: 16,
        ry: 16,
        fill: "#38bdf8"
      },
      {
        type: "textbox",
        text: "REGISTER NOW →",
        left: 145,
        top: 942,
        fontSize: 24,
        fontFamily: "Inter",
        fontWeight: "bold",
        fill: "#0f172a"
      }
    ]
  },
  {
    id: "fitness-bootcamp-flyer",
    title: "CrossFit & High Intensity Bootcamp",
    category: "Posters & Flyers",
    dimensions: { width: 1200, height: 1800 },
    backgroundColor: "#111827",
    elements: [
      {
        type: "rect",
        left: 80,
        top: 80,
        width: 1040,
        height: 1640,
        fill: "transparent",
        stroke: "#f59e0b",
        strokeWidth: 4,
        rx: 16,
        ry: 16
      },
      {
        type: "rect",
        left: 120,
        top: 140,
        width: 260,
        height: 52,
        fill: "#ef4444",
        rx: 8,
        ry: 8
      },
      {
        type: "textbox",
        text: "🔥 30-DAY CHALLENGE",
        left: 140,
        top: 152,
        fontSize: 20,
        fontFamily: "Inter",
        fontWeight: "bold",
        fill: "#ffffff"
      },
      {
        type: "textbox",
        text: "TRANSFORM\nYOUR BODY\n& MINDSET",
        left: 120,
        top: 240,
        fontSize: 92,
        fontFamily: "Oswald",
        fontWeight: "bold",
        fill: "#f59e0b",
        lineHeight: 1.05
      },
      {
        type: "textbox",
        text: "High-intensity functional fitness, elite strength conditioning, and personalized nutrition plans led by Olympic certified coaches.",
        left: 120,
        top: 600,
        width: 900,
        fontSize: 28,
        fontFamily: "Inter",
        fill: "#e5e7eb",
        lineHeight: 1.4
      },
      {
        type: "rect",
        left: 120,
        top: 760,
        width: 960,
        height: 180,
        fill: "#1f2937",
        rx: 16,
        ry: 16
      },
      {
        type: "textbox",
        text: "⚡ DAILY SCHEDULE",
        left: 160,
        top: 790,
        fontSize: 24,
        fontFamily: "Inter",
        fontWeight: "bold",
        fill: "#f59e0b"
      },
      {
        type: "textbox",
        text: "Morning: 06:00 AM - 08:00 AM   |   Evening: 05:30 PM - 07:30 PM\nOpen Gym Access: 08:00 AM - 10:00 PM Daily",
        left: 160,
        top: 840,
        fontSize: 22,
        fontFamily: "Inter",
        fill: "#9ca3af",
        lineHeight: 1.4
      },
      {
        type: "rect",
        left: 120,
        top: 1020,
        width: 420,
        height: 80,
        fill: "#ef4444",
        rx: 16,
        ry: 16
      },
      {
        type: "textbox",
        text: "CLAIM FREE TRIAL PASS",
        left: 160,
        top: 1045,
        fontSize: 26,
        fontFamily: "Inter",
        fontWeight: "bold",
        fill: "#ffffff"
      }
    ]
  },
  {
    id: "luxury-real-estate",
    title: "Luxury Real Estate Open House",
    category: "Posters & Flyers",
    dimensions: { width: 1275, height: 1650 },
    backgroundColor: "#0f172a",
    elements: [
      {
        type: "rect",
        left: 100,
        top: 100,
        width: 1075,
        height: 1450,
        fill: "transparent",
        stroke: "#d4af37",
        strokeWidth: 2
      },
      {
        type: "textbox",
        text: "EXCLUSIVE PROPERTY PREVIEW",
        left: 150,
        top: 160,
        fontSize: 22,
        fontFamily: "Inter",
        fontWeight: "600",
        fill: "#d4af37"
      },
      {
        type: "textbox",
        text: "THE HORIZON VILLA",
        left: 150,
        top: 210,
        fontSize: 76,
        fontFamily: "Playfair Display",
        fontWeight: "bold",
        fill: "#ffffff"
      },
      {
        type: "textbox",
        text: "742 Evergreen Terrace, Beverly Hills, CA",
        left: 150,
        top: 310,
        fontSize: 24,
        fontFamily: "Inter",
        fill: "#94a3b8"
      },
      {
        type: "rect",
        left: 150,
        top: 380,
        width: 975,
        height: 380,
        fill: "#1e293b",
        rx: 12,
        ry: 12
      },
      {
        type: "textbox",
        text: "📷 [ LUXURY ARCHITECTURAL HERO IMAGE ]\nClick to upload or replace with your property photo",
        left: 280,
        top: 540,
        fontSize: 24,
        fontFamily: "Inter",
        fill: "#64748b",
        textAlign: "center"
      },
      {
        type: "rect",
        left: 150,
        top: 800,
        width: 300,
        height: 100,
        fill: "#1e293b",
        rx: 12,
        ry: 12
      },
      {
        type: "textbox",
        text: "🛏 5 BEDROOMS\n🛁 6 BATHROOMS",
        left: 180,
        top: 825,
        fontSize: 20,
        fontFamily: "Inter",
        fill: "#f8fafc"
      },
      {
        type: "rect",
        left: 480,
        top: 800,
        width: 300,
        height: 100,
        fill: "#1e293b",
        rx: 12,
        ry: 12
      },
      {
        type: "textbox",
        text: "📐 6,800 SQ FT\n🏊 INFINITY POOL",
        left: 510,
        top: 825,
        fontSize: 20,
        fontFamily: "Inter",
        fill: "#f8fafc"
      },
      {
        type: "rect",
        left: 810,
        top: 800,
        width: 315,
        height: 100,
        fill: "#1e293b",
        rx: 12,
        ry: 12
      },
      {
        type: "textbox",
        text: "💰 $4,850,000\nOFFERED BY SOTHEBY'S",
        left: 830,
        top: 825,
        fontSize: 20,
        fontFamily: "Inter",
        fontWeight: "bold",
        fill: "#d4af37"
      }
    ]
  },

  // ============================================================
  // 2. SOCIAL MEDIA & INSTAGRAM
  // ============================================================
  {
    id: "summer-flash-sale",
    title: "Mega Flash Sale 50% Off",
    category: "Social Media",
    dimensions: { width: 1080, height: 1080 },
    backgroundColor: "#f43f5e",
    elements: [
      {
        type: "circle",
        left: -100,
        top: -100,
        radius: 350,
        fill: "#be123c",
        opacity: 0.4
      },
      {
        type: "circle",
        left: 650,
        top: 650,
        radius: 300,
        fill: "#fda4af",
        opacity: 0.25
      },
      {
        type: "rect",
        left: 100,
        top: 120,
        width: 220,
        height: 48,
        fill: "#ffffff",
        rx: 24,
        ry: 24
      },
      {
        type: "textbox",
        text: "⚡ LIMITED TIME",
        left: 130,
        top: 132,
        fontSize: 18,
        fontFamily: "Inter",
        fontWeight: "bold",
        fill: "#e11d48"
      },
      {
        type: "textbox",
        text: "SUMMER\nMEGA SALE",
        left: 100,
        top: 220,
        fontSize: 96,
        fontFamily: "Montserrat",
        fontWeight: "bold",
        fill: "#ffffff",
        lineHeight: 1.05
      },
      {
        type: "rect",
        left: 100,
        top: 480,
        width: 480,
        height: 130,
        fill: "#fbbf24",
        rx: 16,
        ry: 16
      },
      {
        type: "textbox",
        text: "UP TO 50% OFF",
        left: 130,
        top: 510,
        fontSize: 54,
        fontFamily: "Montserrat",
        fontWeight: "bold",
        fill: "#0f172a"
      },
      {
        type: "textbox",
        text: "Don't miss our biggest markdown of the year. Premium clothing, accessories, and tech items at unbeatable prices.",
        left: 100,
        top: 660,
        width: 800,
        fontSize: 26,
        fontFamily: "Inter",
        fill: "#ffe4e6",
        lineHeight: 1.4
      },
      {
        type: "rect",
        left: 100,
        top: 780,
        width: 420,
        height: 80,
        fill: "#ffffff",
        rx: 16,
        ry: 16
      },
      {
        type: "textbox",
        text: "USE CODE: SUMMER50",
        left: 140,
        top: 805,
        fontSize: 26,
        fontFamily: "Inter",
        fontWeight: "bold",
        fill: "#be123c"
      }
    ]
  },
  {
    id: "artisan-coffee-promo",
    title: "Artisan Coffee House & Bakery",
    category: "Social Media",
    dimensions: { width: 1080, height: 1080 },
    backgroundColor: "#29180f",
    elements: [
      {
        type: "rect",
        left: 60,
        top: 60,
        width: 960,
        height: 960,
        fill: "transparent",
        stroke: "#d4a373",
        strokeWidth: 2
      },
      {
        type: "textbox",
        text: "ESTD. 2024 • SPECIALTY ROASTS",
        left: 320,
        top: 140,
        fontSize: 20,
        fontFamily: "Inter",
        fontWeight: "600",
        fill: "#d4a373",
        textAlign: "center"
      },
      {
        type: "textbox",
        text: "FRESH BREWED\nEVERY MORNING",
        left: 140,
        top: 220,
        width: 800,
        fontSize: 72,
        fontFamily: "Playfair Display",
        fontWeight: "bold",
        fill: "#faedcd",
        textAlign: "center",
        lineHeight: 1.15
      },
      {
        type: "textbox",
        text: "Handcrafted espresso, velvety oat milk lattes, and artisan sourdough pastries baked fresh before dawn.",
        left: 180,
        top: 440,
        width: 720,
        fontSize: 24,
        fontFamily: "Inter",
        fill: "#ccd5ae",
        textAlign: "center",
        lineHeight: 1.4
      },
      {
        type: "rect",
        left: 290,
        top: 560,
        width: 500,
        height: 240,
        fill: "#3f2314",
        rx: 16,
        ry: 16
      },
      {
        type: "textbox",
        text: "☕ TODAY'S SPECIAL\nIced Salted Caramel Cold Brew\nwith Vanilla Sweet Cream\nNow Only $4.50",
        left: 320,
        top: 590,
        width: 440,
        fontSize: 22,
        fontFamily: "Playfair Display",
        fill: "#faedcd",
        textAlign: "center",
        lineHeight: 1.4
      },
      {
        type: "textbox",
        text: "📍 128 Downtown Blvd  •  Open Daily 6am - 6pm",
        left: 260,
        top: 860,
        fontSize: 20,
        fontFamily: "Inter",
        fill: "#d4a373",
        textAlign: "center"
      }
    ]
  },
  {
    id: "live-ai-webinar",
    title: "Live Masterclass & AI Webinar",
    category: "Social Media",
    dimensions: { width: 1080, height: 1080 },
    backgroundColor: "#090d16",
    elements: [
      {
        type: "circle",
        left: 100,
        top: 100,
        radius: 300,
        fill: "#2563eb",
        opacity: 0.2
      },
      {
        type: "rect",
        left: 100,
        top: 120,
        width: 220,
        height: 44,
        fill: "#1e3a8a",
        rx: 22,
        ry: 22
      },
      {
        type: "textbox",
        text: "🔴 LIVE WEBINAR",
        left: 130,
        top: 132,
        fontSize: 18,
        fontFamily: "Inter",
        fontWeight: "bold",
        fill: "#60a5fa"
      },
      {
        type: "textbox",
        text: "SCALING SAAS\nWITH MODERN AI",
        left: 100,
        top: 210,
        fontSize: 78,
        fontFamily: "Montserrat",
        fontWeight: "bold",
        fill: "#ffffff",
        lineHeight: 1.1
      },
      {
        type: "textbox",
        text: "A practical 60-minute deep dive into building production-ready AI agents, LLM orchestration, and reducing inference costs by 80%.",
        left: 100,
        top: 420,
        width: 880,
        fontSize: 24,
        fontFamily: "Inter",
        fill: "#94a3b8",
        lineHeight: 1.4
      },
      {
        type: "rect",
        left: 100,
        top: 560,
        width: 880,
        height: 180,
        fill: "#1e293b",
        rx: 16,
        ry: 16
      },
      {
        type: "textbox",
        text: "🎙 KEYNOTE SPEAKERS\nDr. Sarah Chen — VP of AI Research\nMarcus Vance — Lead Systems Architect, CloudScale",
        left: 140,
        top: 600,
        fontSize: 22,
        fontFamily: "Inter",
        fill: "#f8fafc",
        lineHeight: 1.5
      },
      {
        type: "rect",
        left: 100,
        top: 790,
        width: 380,
        height: 72,
        fill: "#3b82f6",
        rx: 16,
        ry: 16
      },
      {
        type: "textbox",
        text: "RESERVE FREE SEAT",
        left: 140,
        top: 812,
        fontSize: 24,
        fontFamily: "Inter",
        fontWeight: "bold",
        fill: "#ffffff"
      }
    ]
  },

  // ============================================================
  // 3. YOUTUBE THUMBNAILS (1280 × 720)
  // ============================================================
  {
    id: "youtube-dev-guide",
    title: "Full-Stack Dev in 30 Days",
    category: "YouTube",
    dimensions: { width: 1280, height: 720 },
    backgroundColor: "#030712",
    elements: [
      {
        type: "circle",
        left: 80,
        top: 60,
        radius: 280,
        fill: "#6366f1",
        opacity: 0.25
      },
      {
        type: "rect",
        left: 80,
        top: 80,
        width: 220,
        height: 48,
        fill: "#ef4444",
        rx: 8,
        ry: 8
      },
      {
        type: "textbox",
        text: "COMPLETE GUIDE",
        left: 105,
        top: 92,
        fontSize: 20,
        fontFamily: "Inter",
        fontWeight: "bold",
        fill: "#ffffff"
      },
      {
        type: "textbox",
        text: "HOW I MASTERED\nFULL-STACK DEV\nIN 30 DAYS",
        left: 80,
        top: 170,
        fontSize: 78,
        fontFamily: "Montserrat",
        fontWeight: "bold",
        fill: "#ffffff",
        lineHeight: 1.05
      },
      {
        type: "rect",
        left: 80,
        top: 480,
        width: 340,
        height: 70,
        fill: "#facc15",
        rx: 12,
        ry: 12
      },
      {
        type: "textbox",
        text: "ZERO TO HIRED",
        left: 110,
        top: 498,
        fontSize: 32,
        fontFamily: "Montserrat",
        fontWeight: "bold",
        fill: "#030712"
      },
      {
        type: "rect",
        left: 780,
        top: 80,
        width: 420,
        height: 540,
        fill: "#1f2937",
        rx: 24,
        ry: 24
      },
      {
        type: "textbox",
        text: "💻\n\n[ CODE PREVIEW\n& REACTION FRAME ]\n\nClick to add your photo",
        left: 830,
        top: 240,
        width: 320,
        fontSize: 24,
        fontFamily: "Inter",
        fill: "#9ca3af",
        textAlign: "center"
      }
    ]
  },
  {
    id: "youtube-ai-tools",
    title: "10 AI Tools Replacing Entire Teams",
    category: "YouTube",
    dimensions: { width: 1280, height: 720 },
    backgroundColor: "#09090b",
    elements: [
      {
        type: "rect",
        left: 0,
        top: 0,
        width: 1280,
        height: 720,
        fill: "#09090b"
      },
      {
        type: "circle",
        left: 700,
        top: 200,
        radius: 350,
        fill: "#10b981",
        opacity: 0.18
      },
      {
        type: "rect",
        left: 70,
        top: 70,
        width: 180,
        height: 48,
        fill: "#10b981",
        rx: 8,
        ry: 8
      },
      {
        type: "textbox",
        text: "NEW FOR 2026",
        left: 88,
        top: 82,
        fontSize: 20,
        fontFamily: "Inter",
        fontWeight: "bold",
        fill: "#022c22"
      },
      {
        type: "textbox",
        text: "10 INSANE\nAI TOOLS",
        left: 70,
        top: 150,
        fontSize: 100,
        fontFamily: "Montserrat",
        fontWeight: "bold",
        fill: "#ffffff",
        lineHeight: 1.05
      },
      {
        type: "textbox",
        text: "THAT REPLACE AN ENTIRE TEAM",
        left: 70,
        top: 400,
        fontSize: 38,
        fontFamily: "Inter",
        fontWeight: "bold",
        fill: "#34d399"
      },
      {
        type: "rect",
        left: 70,
        top: 490,
        width: 480,
        height: 90,
        fill: "#18181b",
        stroke: "#27272a",
        strokeWidth: 2,
        rx: 16,
        ry: 16
      },
      {
        type: "textbox",
        text: "⚡ 100% FREE & OPEN SOURCE",
        left: 100,
        top: 520,
        fontSize: 26,
        fontFamily: "Inter",
        fontWeight: "bold",
        fill: "#fbbf24"
      }
    ]
  },
  {
    id: "youtube-invest-money",
    title: "How to Invest $1,000 Wisely",
    category: "YouTube",
    dimensions: { width: 1280, height: 720 },
    backgroundColor: "#052e16",
    elements: [
      {
        type: "circle",
        left: 800,
        top: 100,
        radius: 300,
        fill: "#22c55e",
        opacity: 0.2
      },
      {
        type: "textbox",
        text: "FINANCE & WEALTH",
        left: 80,
        top: 80,
        fontSize: 24,
        fontFamily: "Inter",
        fontWeight: "bold",
        fill: "#4ade80"
      },
      {
        type: "textbox",
        text: "HOW TO INVEST\nYOUR FIRST $1,000",
        left: 80,
        top: 140,
        fontSize: 82,
        fontFamily: "Montserrat",
        fontWeight: "bold",
        fill: "#ffffff",
        lineHeight: 1.1
      },
      {
        type: "rect",
        left: 80,
        top: 360,
        width: 480,
        height: 120,
        fill: "#15803d",
        rx: 16,
        ry: 16
      },
      {
        type: "textbox",
        text: "📈 STEP-BY-STEP STRATEGY",
        left: 110,
        top: 400,
        fontSize: 32,
        fontFamily: "Montserrat",
        fontWeight: "bold",
        fill: "#ffffff"
      },
      {
        type: "textbox",
        text: "ETFs, Index Funds, and High Yield Wealth Systems",
        left: 80,
        top: 530,
        fontSize: 26,
        fontFamily: "Inter",
        fill: "#bbf7d0"
      }
    ]
  },

  // ============================================================
  // 4. BUSINESS & PRESENTATION
  // ============================================================
  {
    id: "corporate-pitch-deck",
    title: "Modern Startup Pitch Deck Title",
    category: "Business & Pitch",
    dimensions: { width: 1920, height: 1080 },
    backgroundColor: "#0a0e17",
    elements: [
      {
        type: "circle",
        left: 1200,
        top: 200,
        radius: 450,
        fill: "#3b82f6",
        opacity: 0.15
      },
      {
        type: "rect",
        left: 160,
        top: 180,
        width: 240,
        height: 48,
        fill: "#1e3a8a",
        rx: 24,
        ry: 24
      },
      {
        type: "textbox",
        text: "SERIES A PITCH DECK",
        left: 190,
        top: 194,
        fontSize: 18,
        fontFamily: "Inter",
        fontWeight: "bold",
        fill: "#93c5fd"
      },
      {
        type: "textbox",
        text: "REVOLUTIONIZING\nDOCUMENT & IMAGE\nINTELLIGENCE",
        left: 160,
        top: 280,
        fontSize: 92,
        fontFamily: "Montserrat",
        fontWeight: "bold",
        fill: "#ffffff",
        lineHeight: 1.15
      },
      {
        type: "textbox",
        text: "Building the next generation multimodal creative workspace for enterprise teams worldwide.",
        left: 160,
        top: 660,
        width: 1100,
        fontSize: 30,
        fontFamily: "Inter",
        fill: "#94a3b8",
        lineHeight: 1.4
      },
      {
        type: "rect",
        left: 160,
        top: 800,
        width: 1600,
        height: 2,
        fill: "#1e293b"
      },
      {
        type: "textbox",
        text: "PRESENTED BY AIEDITO LABS  •  STRICTLY CONFIDENTIAL",
        left: 160,
        top: 840,
        fontSize: 22,
        fontFamily: "Inter",
        fill: "#64748b"
      }
    ]
  },
  {
    id: "minimal-business-card",
    title: "Executive Minimalist Business Card",
    category: "Business & Pitch",
    dimensions: { width: 1050, height: 600 },
    backgroundColor: "#0f172a",
    elements: [
      {
        type: "rect",
        left: 40,
        top: 40,
        width: 970,
        height: 520,
        fill: "#1e293b",
        stroke: "#334155",
        strokeWidth: 2,
        rx: 16,
        ry: 16
      },
      {
        type: "textbox",
        text: "ALEXANDER WRIGHT",
        left: 90,
        top: 130,
        fontSize: 44,
        fontFamily: "Montserrat",
        fontWeight: "bold",
        fill: "#f8fafc"
      },
      {
        type: "textbox",
        text: "CHIEF ARCHITECT & FOUNDER",
        left: 90,
        top: 190,
        fontSize: 20,
        fontFamily: "Inter",
        fontWeight: "500",
        fill: "#d4af37"
      },
      {
        type: "rect",
        left: 90,
        top: 240,
        width: 140,
        height: 4,
        fill: "#d4af37"
      },
      {
        type: "textbox",
        text: "📧 alexander@aiedito.com\n📱 +1 (555) 019-2834\n🌐 www.aiedito.com\n📍 San Francisco, CA",
        left: 90,
        top: 280,
        fontSize: 22,
        fontFamily: "Inter",
        fill: "#94a3b8",
        lineHeight: 1.5
      }
    ]
  },

  // ============================================================
  // 5. QUOTES & CARDS
  // ============================================================
  {
    id: "inspirational-quote",
    title: "Minimalist Thought & Daily Quote",
    category: "Quotes & Cards",
    dimensions: { width: 1080, height: 1080 },
    backgroundColor: "#1e1b4b",
    elements: [
      {
        type: "circle",
        left: 540,
        top: 540,
        radius: 350,
        fill: "#4338ca",
        opacity: 0.25
      },
      {
        type: "textbox",
        text: "“",
        left: 120,
        top: 160,
        fontSize: 180,
        fontFamily: "Georgia",
        fill: "#818cf8",
        opacity: 0.4
      },
      {
        type: "textbox",
        text: "The best way to predict\nthe future is to invent it.",
        left: 140,
        top: 380,
        width: 800,
        fontSize: 60,
        fontFamily: "Playfair Display",
        fontWeight: "bold",
        fill: "#ffffff",
        lineHeight: 1.3
      },
      {
        type: "textbox",
        text: "— ALAN KAY",
        left: 140,
        top: 650,
        fontSize: 24,
        fontFamily: "Inter",
        fontWeight: "600",
        fill: "#a5b4fc"
      }
    ]
  },
  {
    id: "certificate-achievement",
    title: "Certificate of Professional Achievement",
    category: "Quotes & Cards",
    dimensions: { width: 1920, height: 1080 },
    backgroundColor: "#0d131f",
    elements: [
      {
        type: "rect",
        left: 60,
        top: 60,
        width: 1800,
        height: 960,
        fill: "transparent",
        stroke: "#d4af37",
        strokeWidth: 4
      },
      {
        type: "rect",
        left: 80,
        top: 80,
        width: 1760,
        height: 920,
        fill: "transparent",
        stroke: "#d4af37",
        strokeWidth: 1
      },
      {
        type: "textbox",
        text: "CERTIFICATE OF EXCELLENCE",
        left: 560,
        top: 160,
        fontSize: 38,
        fontFamily: "Cinzel",
        fontWeight: "bold",
        fill: "#d4af37",
        textAlign: "center"
      },
      {
        type: "textbox",
        text: "THIS RECOGNITION IS PROUDLY PRESENTED TO",
        left: 620,
        top: 270,
        fontSize: 20,
        fontFamily: "Inter",
        fill: "#94a3b8",
        textAlign: "center"
      },
      {
        type: "textbox",
        text: "JANE DOE",
        left: 680,
        top: 360,
        fontSize: 76,
        fontFamily: "Playfair Display",
        fontWeight: "bold",
        fill: "#ffffff",
        textAlign: "center"
      },
      {
        type: "rect",
        left: 480,
        top: 480,
        width: 960,
        height: 2,
        fill: "#d4af37"
      },
      {
        type: "textbox",
        text: "In recognition of outstanding performance, creative mastery, and leadership in the 2026 AIEdito Creative Fellowship Program.",
        left: 460,
        top: 520,
        width: 1000,
        fontSize: 24,
        fontFamily: "Inter",
        fill: "#cbd5e1",
        textAlign: "center",
        lineHeight: 1.5
      },
      {
        type: "textbox",
        text: "DATE: NOVEMBER 29, 2026",
        left: 360,
        top: 760,
        fontSize: 20,
        fontFamily: "Inter",
        fill: "#94a3b8"
      },
      {
        type: "textbox",
        text: "SIGNATURE: ____________________",
        left: 1160,
        top: 760,
        fontSize: 20,
        fontFamily: "Inter",
        fill: "#94a3b8"
      }
    ]
  },

  // ============================================================
  // 6. MARKETING & COMMERCE
  // ============================================================
  {
    id: "black-friday-banner",
    title: "Black Friday Cyber Super Deal",
    category: "Marketing",
    dimensions: { width: 1080, height: 1080 },
    backgroundColor: "#000000",
    elements: [
      {
        type: "rect",
        left: 100,
        top: 100,
        width: 880,
        height: 880,
        fill: "transparent",
        stroke: "#facc15",
        strokeWidth: 4,
        rx: 24,
        ry: 24
      },
      {
        type: "rect",
        left: 140,
        top: 140,
        width: 240,
        height: 50,
        fill: "#facc15",
        rx: 12,
        ry: 12
      },
      {
        type: "textbox",
        text: "CYBER DEALS",
        left: 175,
        top: 154,
        fontSize: 22,
        fontFamily: "Montserrat",
        fontWeight: "bold",
        fill: "#000000"
      },
      {
        type: "textbox",
        text: "BLACK\nFRIDAY",
        left: 140,
        top: 240,
        fontSize: 120,
        fontFamily: "Montserrat",
        fontWeight: "bold",
        fill: "#ffffff",
        lineHeight: 0.95
      },
      {
        type: "textbox",
        text: "MASSIVE 70% DISCOUNT",
        left: 140,
        top: 510,
        fontSize: 48,
        fontFamily: "Montserrat",
        fontWeight: "bold",
        fill: "#facc15"
      },
      {
        type: "textbox",
        text: "Everything on the store must go. Exclusive prices available for 48 hours only.",
        left: 140,
        top: 610,
        width: 780,
        fontSize: 24,
        fontFamily: "Inter",
        fill: "#a1a1aa",
        lineHeight: 1.4
      },
      {
        type: "rect",
        left: 140,
        top: 730,
        width: 360,
        height: 76,
        fill: "#facc15",
        rx: 16,
        ry: 16
      },
      {
        type: "textbox",
        text: "SHOP NOW →",
        left: 200,
        top: 752,
        fontSize: 28,
        fontFamily: "Montserrat",
        fontWeight: "bold",
        fill: "#000000"
      }
    ]
  },
  {
    id: "agency-hero-banner",
    title: "Digital Agency Header Banner",
    category: "Marketing",
    dimensions: { width: 1200, height: 630 },
    backgroundColor: "#0f172a",
    elements: [
      {
        type: "circle",
        left: 850,
        top: 100,
        radius: 280,
        fill: "#6366f1",
        opacity: 0.25
      },
      {
        type: "rect",
        left: 80,
        top: 80,
        width: 220,
        height: 40,
        fill: "#1e293b",
        stroke: "#6366f1",
        strokeWidth: 2,
        rx: 20,
        ry: 20
      },
      {
        type: "textbox",
        text: "CREATIVE STUDIO",
        left: 110,
        top: 90,
        fontSize: 16,
        fontFamily: "Inter",
        fontWeight: "bold",
        fill: "#a5b4fc"
      },
      {
        type: "textbox",
        text: "WE DESIGN DIGITAL\nEXPERIENCES THAT GROW",
        left: 80,
        top: 150,
        fontSize: 54,
        fontFamily: "Montserrat",
        fontWeight: "bold",
        fill: "#ffffff",
        lineHeight: 1.15
      },
      {
        type: "textbox",
        text: "Brand identity, web platforms, and AI product design for high-growth tech ventures.",
        left: 80,
        top: 310,
        width: 800,
        fontSize: 22,
        fontFamily: "Inter",
        fill: "#94a3b8"
      },
      {
        type: "rect",
        left: 80,
        top: 410,
        width: 280,
        height: 64,
        fill: "#6366f1",
        rx: 12,
        ry: 12
      },
      {
        type: "textbox",
        text: "START A PROJECT",
        left: 115,
        top: 430,
        fontSize: 20,
        fontFamily: "Inter",
        fontWeight: "bold",
        fill: "#ffffff"
      }
    ]
  }
];
