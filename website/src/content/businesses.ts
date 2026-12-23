export type BusinessProfile = {
  slug: string;
  category: string;
  name: string;
  description: string;
  image: { src: string; alt: string };
  offerings: readonly { label: string; description: string }[];
  productsHref?: string;
};

export const businessPortfolio: readonly BusinessProfile[] = [
  {
    slug: "industrial-fasteners-bearings",
    category: "Industrial distribution",
    name: "Industrial Fasteners & Bearings",
    description: "We distribute stainless steel fasteners and bearings for industrial and commercial supply requirements. Fasteners and bearings were the consortium’s first lines of business.",
    image: { src: "/businesses/industrial-fasteners.png", alt: "Stainless steel bolts and hex nuts arranged on a dark surface" },
    offerings: [
      { label: "Stainless steel fasteners", description: "A range that includes grade 304 stainless steel fasteners." },
      { label: "Bearings", description: "The company has handled brands including SKF, FAG, NBC and HCH." },
      { label: "Supply enquiries", description: "Discuss the fasteners and bearings your project or business needs." },
    ],
  },
  {
    slug: "educational-toys",
    category: "Learning through play",
    name: "Educational Toys",
    description: "We distribute educational toys with a focus on Indian-made products. The range supports learning through play, giving children opportunities to explore, think creatively and build cognitive skills.",
    image: { src: "/businesses/educational-toys.png", alt: "Colourful wooden puzzles, blocks and other educational toys" },
    offerings: [
      { label: "Indian-made products", description: "A focus on educational toys from Made in India brands." },
      { label: "Learning and creativity", description: "Play-based products that encourage exploration and problem-solving." },
      { label: "Distribution enquiries", description: "Connect with us about educational toy supply and distribution." },
    ],
  },
  {
    slug: "fmcg-health-essentials",
    category: "Consumer products",
    name: "FMCG & Health Essentials",
    description: "Our consumer goods business includes Greenbae, our own health essentials brand, and products from associated brands such as MICAE. We focus on product quality and on serving customers through a carefully selected range.",
    image: { src: "/products/greenbae-veggie-vitals-pack.avif", alt: "Greenbae Veggie Vitals product packaging" },
    offerings: [
      { label: "Greenbae", description: "Our own range includes Greenbae Nutri Mix and Greenbae Veggie Vitals." },
      { label: "Associated products", description: "The consumer portfolio also includes MICAE Ginger Can and Hairoca Pure Ayurvedic Hair Oil." },
    ],
    productsHref: "/businesses/fmcg-health-essentials#products",
  },
];

export const businessCommitments = [
  { title: "Quality and reliability", description: "We choose products with care and pay attention to the requirements each customer brings." },
  { title: "Integrity in business", description: "We keep conversations straightforward and take responsibility for the commitments we make." },
  { title: "Relationships that last", description: "We aim to earn repeat business by listening to customers and serving them well." },
] as const;
