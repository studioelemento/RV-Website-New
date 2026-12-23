type DetailPhoto = { src: string; alt: string; illustrative?: boolean };

type DetailIntro = {
  name: string;
  category: string;
  description: string;
  image: DetailPhoto;
  enquiry: { title: string; description: string };
};

export const businessDetails = {
  "industrial-fasteners-bearings": {
    name: "Industrial Fasteners & Bearings",
    category: "Industrial distribution",
    description: "Stainless steel fasteners and bearings for industrial and commercial supply requirements.",
    image: { src: "/businesses/industrial-fasteners.png", alt: "Stainless steel bolts and hex nuts on a dark surface" },
    enquiry: { title: "Discuss your industrial supply requirements.", description: "Share the components and quantities you need so we can discuss your enquiry." },
  },
  "educational-toys": {
    name: "Educational Toys",
    category: "Learning through play",
    description: "We distribute educational toys with a focus on products made in India and the ways children learn through play.",
    image: { src: "/businesses/learning-through-play.webp", alt: "A child and an adult placing wooden blocks together", illustrative: true },
    enquiry: { title: "Talk to us about educational toy distribution.", description: "Get in touch to discuss your supply or distribution requirements." },
  },
  "fmcg-health-essentials": {
    name: "FMCG & Health Essentials",
    category: "Consumer products",
    description: "Everyday consumer goods and health essentials, including our own Greenbae brand and products from associated brands.",
    image: { src: "/products/greenbae-veggie-vitals-pack.avif", alt: "Greenbae Veggie Vitals product packaging" },
    enquiry: { title: "Get in touch about our consumer range.", description: "Talk to us about Greenbae, other products in our portfolio, or distribution enquiries." },
  },
} as const satisfies Record<string, DetailIntro>;

export type BusinessSlug = keyof typeof businessDetails;

export const industrialDetails = {
  intro: "Fasteners and bearings were the consortium’s first lines of business. Our work centres on distribution and on understanding what commercial and industrial customers need for their applications.",
  fasteners: "Our stainless steel range includes grade 304 fasteners. If your requirement specifies a material grade or a particular dimension, include it in your enquiry so the item can be discussed accurately.",
  bearings: "SKF, FAG, NBC and HCH are bearing brands RV Brothers has handled. If you are replacing an existing bearing, share its reference or the application details when you enquire.",
  bearingImage: {
    src: "/businesses/ball-bearing-reference.jpg",
    alt: "A metal ball bearing showing the rolling elements between two rings",
  },
  commitments: [
    { title: "Understand the requirement", description: "Start with the application, component reference and quantities you need." },
    { title: "Keep supply discussions specific", description: "Discuss the grade, fit, and bearing reference for the requested components with our team." },
    { title: "Build reliable relationships", description: "We value product quality, clear communication and long-term customer relationships." },
  ],
} as const;

export const toyDetails = {
  intro: "RV Brothers distributes educational toys with a focus on Indian-made products. The business places play at the centre of the range, with products intended to give children room to explore and learn.",
  learning: [
    { title: "Explore through play", description: "Hands-on play gives children a chance to try, observe what happens and try again." },
    { title: "Make room for creativity", description: "Open-ended activities invite children to make choices and experiment with ideas." },
    { title: "Support cognitive development", description: "Educational play can encourage children to notice patterns, work through simple problems and think about different solutions." },
  ],
  distribution: "Our focus is on educational toys from Indian-made brands. For distribution enquiries, tell us about the audience and the type of learning or play experience you are looking for. We can discuss suitable options for your requirements.",
} as const;

export const consumerDetails = {
  intro: "The consumer business brings together everyday products and health essentials. Greenbae is RV Brothers’ own brand. The portfolio also includes products sold under other brand names.",
  greenbae: "RV Brothers developed Greenbae as its own health essentials line. Greenbae Nutri Mix and Veggie Vitals are part of that range.",
  associated: [
    { title: "MICAE", description: "The consortium expanded its consumer business through an association with MICAE. MICAE Ginger Can appears in the existing product portfolio." },
    { title: "Hairoca", description: "Hairoca Pure Ayurvedic Hair Oil is listed in the consumer portfolio under the Hairoca name." },
  ],
  commitment: "We focus on the quality of the products we offer and on helping customers identify the items and pack sizes that suit their needs.",
} as const;
