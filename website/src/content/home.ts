export const homeHero = {
  title: ["Diverse businesses.", "Shared values.", "Lasting impact."],
  description: "A family-run business consortium serving communities and industry through fasteners and bearings, educational toys, and health essentials.",
  image: "/businesses/industrial-fasteners.png",
  alt: "Stainless steel fasteners supplied by the industrial business division",
} as const;

export const homeBusinesses = [
  { title: "Industrial Fasteners & Bearings", description: "Stainless steel fasteners and bearings for industrial supply needs.", image: "/businesses/industrial-fasteners.png", alt: "Stainless steel bolts and hex nuts", href: "/businesses/industrial-fasteners-bearings" },
  { title: "Educational Toys", description: "Learning through play, with a focus on educational toys made in India.", image: "/businesses/educational-toys.png", alt: "Colourful puzzles, blocks and wooden learning toys", href: "/businesses/educational-toys" },
  { title: "FMCG & Health Essentials", description: "Everyday consumer goods and health essentials from Greenbae and associated brands.", image: "/products/greenbae-veggie-vitals-pack.avif", alt: "Greenbae Veggie Vitals product packaging", href: "/businesses/fmcg-health-essentials" },
] as const;

export const companyStory = {
  title: "A family business with a shared purpose.",
  paragraphs: [
    "RV Brothers Business Consortium grew from supplying fasteners and bearings into a family-run partnership serving industrial, educational and consumer needs.",
    "With educational toys, our own Greenbae line and our association with MICAE, we have broadened what we offer while keeping quality, integrity and customer care at the centre of the business.",
  ],
  image: "/home/business-planning.webp",
  alt: "Hands reviewing papers beside a laptop at a shared table",
  caption: "Illustrative photograph",
} as const;

export const homeCommitments = [
  { title: "Quality and reliability", description: "Our industrial range includes grade 304 stainless steel fasteners and bearings for commercial and industrial customers." },
  { title: "Growth across sectors", description: "From industrial supply, we expanded into educational toys and later introduced our own Greenbae health essentials line." },
  { title: "Integrity and customer care", description: "We work to earn lasting relationships by listening to customers and following through on their needs." },
] as const;

export const homeClients = [
  { name: "Integrated Child Development Scheme", image: "/clients/integrated-child-development-scheme.jpeg" },
  { name: "Kerala State Electricity Board", image: "/clients/kseb.png" },
  { name: "Ministry of Women and Child Development", image: "/clients/ministry-of-women-and-child-development.jpg" },
  { name: "Indian Space Research Organisation", image: "/clients/isro.png" },
  { name: "DEEDI", image: "" },
  { name: "EVM", image: "/clients/evm-source.jpg" },
  { name: "Family Plastics", image: "/clients/family-plastics-source.png" },
  { name: "OKA-Basu’s Metal Technologies", image: "" },
] as const;

export const homeArticles = [
  { title: "Antioxidants and Health: The Missing Link in Your Wellness Routine", excerpt: "An introduction to antioxidants and how familiar fruits, vegetables and herbs fit into everyday eating.", image: "/home/antioxidants.webp", alt: "Illustration of vegetables, herbs and a cup of tea", href: "https://rvbrothers.in/antioxidants-and-health-benefits/" },
  { title: "What Are Antioxidants and Why Should You Eat Foods Rich in Them?", excerpt: "A closer look at antioxidant-rich foods and the ingredients featured in Greenbae Veggie Vitals.", image: "/home/antioxidant-foods.webp", alt: "Bowls of berries, leafy greens and spices beside a cup of tea", href: "https://rvbrothers.in/antioxidant-rich-food-benefits-veggie-vitals/" },
  { title: "Unlock the Secret Power of Ginger: How ‘MICAE Ginger’ Can Combines Nature’s Best Ingredients for Ultimate Health Benefits!", excerpt: "Explore the ginger, lemon and salt at the heart of MICAE Ginger Can.", image: "/home/ginger.webp", alt: "Fresh ginger, lemon slices and a small bowl of salt", href: "https://rvbrothers.in/ginger-health-benefits-and-micae-ginger-can/" },
] as const;
