import type { CmsPageSlug } from "@shared/cms";

export type DefaultCmsPageDefinition = {
  slug: CmsPageSlug;
  title: string;
  sections: {
    sectionKey: string;
    label: string;
    displayOrder: number;
    data: Record<string, unknown>;
  }[];
};

/**
 * Exact verified corporate content migrated verbatim from website/src/content/* and
 * the approved public page components. Never invent company milestones, certifications,
 * partnerships, or statistics.
 */
export const DEFAULT_CMS_PAGES: readonly DefaultCmsPageDefinition[] = [
  {
    slug: "home",
    title: "Homepage",
    sections: [
      {
        sectionKey: "hero",
        label: "1. Hero",
        displayOrder: 0,
        data: {
          titleLines: ["Diverse businesses.", "Shared values.", "Lasting impact."],
          description:
            "A family-run business consortium serving communities and industry through fasteners and bearings, educational toys, and health essentials.",
          image: "/home/munnar-hills.webp",
          alt: "Misty hills and tea terraces in Munnar, Kerala",
          primaryLabel: "Explore Our Businesses",
          primaryHref: "/businesses",
          secondaryLabel: "View Products",
          secondaryHref: "/#products",
        },
      },
      {
        sectionKey: "businesses",
        label: "2. Our Businesses",
        displayOrder: 1,
        data: {
          heading: "Our Businesses",
          intro: "From industrial supplies to learning through play and everyday essentials, each business serves a different need.",
          actionLabel: "Explore business",
          items: [
            {
              title: "Industrial Fasteners & Bearings",
              description: "Stainless steel fasteners and bearings for industrial supply needs.",
              image: "/businesses/industrial-fasteners.png",
              alt: "Stainless steel bolts and hex nuts",
              href: "/businesses/industrial-fasteners-bearings",
            },
            {
              title: "Educational Toys",
              description: "Learning through play, with a focus on educational toys made in India.",
              image: "/businesses/educational-toys.png",
              alt: "Colourful puzzles, blocks and wooden learning toys",
              href: "/businesses/educational-toys",
            },
            {
              title: "FMCG & Health Essentials",
              description: "Everyday consumer goods and health essentials from Greenbae and associated brands.",
              image: "/businesses/fmcg.png",
              alt: "Fresh ginger and ground ginger on a wooden board",
              href: "/businesses/fmcg-health-essentials",
            },
          ],
        },
      },
      {
        sectionKey: "products",
        label: "3. Our Products",
        displayOrder: 2,
        data: {
          heading: "Our Products",
          ctaLabel: "Explore FMCG Products",
          ctaHref: "/businesses/fmcg-health-essentials#products",
          mode: "FEATURED_CATALOGUE",
          selectedProductSlugs: [],
        },
      },
      {
        sectionKey: "story",
        label: "4. Our Story",
        displayOrder: 3,
        data: {
          label: "Our Story",
          heading: "A family business with a shared purpose.",
          paragraphs: [
            "RV Brothers Business Consortium grew from supplying fasteners and bearings into a family-run partnership serving industrial, educational and consumer needs.",
            "With educational toys, our own Greenbae line and our association with MICAE, we have broadened what we offer while keeping quality, integrity and customer care at the centre of the business.",
          ],
          image: "/home/business-planning.webp",
          alt: "Hands reviewing papers beside a laptop at a shared table",
          caption: "Illustrative photograph",
          ctaLabel: "Our Journey",
          ctaHref: "/about",
        },
      },
      {
        sectionKey: "commitments",
        label: "5. Achievements & Commitments",
        displayOrder: 4,
        data: {
          heading: "Achievements and commitments",
          description:
            "From industrial supply to everyday essentials, our growth has been guided by dependable products and lasting customer relationships.",
          items: [
            {
              title: "Quality and reliability",
              description:
                "Our industrial range includes grade 304 stainless steel fasteners and bearings for commercial and industrial customers.",
            },
            {
              title: "Growth across sectors",
              description:
                "From industrial supply, we expanded into educational toys and later introduced our own Greenbae health essentials line.",
            },
            {
              title: "Integrity and customer care",
              description:
                "We work to earn lasting relationships by listening to customers and following through on their needs.",
            },
          ],
        },
      },
      {
        sectionKey: "clients",
        label: "6. Our Clients",
        displayOrder: 5,
        data: {
          heading: "Our Clients",
          items: [
            { name: "Integrated Child Development Scheme", image: "/clients/integrated-child-development-scheme.jpeg", alt: "Integrated Child Development Scheme", url: "" },
            { name: "Kerala State Electricity Board", image: "/clients/kseb.png", alt: "Kerala State Electricity Board", url: "" },
            { name: "Ministry of Women and Child Development", image: "/clients/ministry-of-women-and-child-development.jpg", alt: "Ministry of Women and Child Development", url: "" },
            { name: "Indian Space Research Organisation", image: "/clients/isro.png", alt: "Indian Space Research Organisation", url: "" },
            { name: "DEEDI", image: "", alt: "DEEDI", url: "" },
            { name: "EVM", image: "/clients/evm-source.jpg", alt: "EVM", url: "" },
            { name: "Family Plastics", image: "/clients/family-plastics-source.png", alt: "Family Plastics", url: "" },
            { name: "OKA-Basu’s Metal Technologies", image: "", alt: "OKA-Basu’s Metal Technologies", url: "" },
          ],
        },
      },
      {
        sectionKey: "insights",
        label: "7. Our Insights",
        displayOrder: 6,
        data: {
          heading: "Our Insights",
          ctaLabel: "View All Insights",
          ctaHref: "/insights",
          selectionMode: "LATEST_PUBLISHED",
        },
      },
      {
        sectionKey: "enquiry",
        label: "8. Business Enquiry",
        displayOrder: 7,
        data: {
          heading: "Let’s create value together.",
          description: "For supply enquiries, distribution opportunities or a conversation about working together, get in touch.",
          image: "/home/munnar-tea-estate.webp",
          alt: "",
          ctaLabel: "Get in Touch",
          ctaHref: "/contact",
        },
      },
    ],
  },
  {
    slug: "about",
    title: "About Us",
    sections: [
      {
        sectionKey: "hero",
        label: "Hero",
        displayOrder: 0,
        data: {
          label: "About Us",
          heading: "Built on trust. Growing with purpose.",
          description:
            "Meet the family behind RV Brothers, a Kerala business with roots in industrial distribution and a commitment to the people it serves.",
          image: "/home/about-collaboration-generated.png",
          alt: "Illustrative product-sourcing collaboration with industrial samples and wooden learning blocks",
        },
      },
      {
        sectionKey: "company",
        label: "Company History",
        displayOrder: 1,
        data: {
          kicker: "Who We Are",
          heading: "A family business with roots in industrial supply.",
          image: "/businesses/industrial-fasteners.png",
          alt: "Stainless steel fasteners and nuts",
          caption: "Fasteners and bearings were the consortium’s first lines of business.",
          paragraphs: [
            "RV Brothers Business Consortium began as a family partnership distributing fasteners and bearings. Today, brothers Anand and Aswin Raveendran lead a business that also supplies educational toys and offers consumer goods and health essentials.",
            "The toy business focuses on Indian-made products that support learning through play. In consumer goods, RV Brothers developed Greenbae and expanded its offering through an association with MICAE.",
            "Across the business, the emphasis is on understanding what customers need, supplying dependable products and earning repeat business. RV Brothers has also offered training sessions to help young people build practical skills.",
          ],
        },
      },
      {
        sectionKey: "journey",
        label: "Journey Timeline",
        displayOrder: 2,
        data: {
          heading: "Our Journey",
          description: "From a specialist distributor to a business spanning industrial supply, learning and consumer goods.",
          items: [
            { period: "Early years", title: "A partnership in industrial distribution", description: "The registered family partnership began distributing bearings and stainless steel fasteners, including grade 304 fasteners." },
            { period: "2019", title: "Expansion into educational toys", description: "The consortium added educational toys, with a focus on Indian-made products that help children learn through play." },
            { period: "2020", title: "A wider procurement focus", description: "The industrial business broadened its focus to public-sector tender opportunities." },
            { period: "2022", title: "Online retail", description: "The company extended its retail reach through Amazon and Meesho and created a dedicated website for its toys business." },
            { period: "2023", title: "MICAE and Greenbae", description: "An association with MICAE expanded the consumer goods offering. RV Brothers also launched Greenbae, its own health essentials brand." },
          ],
        },
      },
      {
        sectionKey: "leadership",
        label: "Leadership",
        displayOrder: 3,
        data: {
          heading: "Our Leadership",
          description: "The brothers who lead the partnership and the mentor who helps guide it.",
          items: [
            { name: "Anand Raveendran", role: "Managing Director", image: "/leadership/anand-raveendran.png", biography: "Anand leads the family enterprise alongside his brother Aswin. Both are partners in the business." },
            { name: "Aswin Raveendran", role: "Managing Partner", image: "/leadership/aswin-raveendran.png", biography: "Aswin is a partner in the family business and shares responsibility for leading it with Anand." },
            { name: "Shri P. Raveendran", role: "Mentor", image: "/leadership/raveendran-p.webp", biography: "Former Planning Division Head at ISRO, Shri P. Raveendran mentors the partnership. His values help guide its approach to customer service and its responsibilities to others." },
          ],
        },
      },
      {
        sectionKey: "values",
        label: "Values",
        displayOrder: 4,
        data: {
          heading: "Our Philosophy and Values",
          description: "The principles we return to as the business grows.",
          items: [
            { title: "Trust and simplicity", description: "We aim to keep business straightforward and earn trust through the way we work." },
            { title: "Quality and integrity", description: "We select products with care and put integrity at the centre of our relationships with customers and partners." },
            { title: "Customer commitment", description: "Understanding what customers need and serving them well is the basis for long-term relationships." },
            { title: "Social responsibility", description: "We support learning through educational toys and have offered training to help young people develop practical skills." },
          ],
        },
      },
      {
        sectionKey: "achievements",
        label: "Achievements & Commitments",
        displayOrder: 5,
        data: {
          heading: "Achievements and Credentials",
          description: "How we’ve grown our product range and reached customers across different sectors.",
          items: [
            { title: "Specialist industrial supply", description: "The industrial range includes grade 304 stainless steel fasteners. The company has handled bearings from SKF, FAG, NBC and HCH." },
            { title: "A broader retail reach", description: "Alongside its distribution work, RV Brothers brought its products to online customers and established a dedicated web presence for educational toys." },
            { title: "A consumer brand of its own", description: "The Greenbae range includes Nutri Mix and Veggie Vitals. It sits alongside associated products such as MICAE Ginger Can in the consumer portfolio." },
          ],
        },
      },
      {
        sectionKey: "closing",
        label: "Closing Call to Action",
        displayOrder: 6,
        data: {
          heading: "Let’s talk about working together.",
          primaryLabel: "Explore Our Businesses",
          primaryHref: "/businesses",
          secondaryLabel: "Contact Us",
          secondaryHref: "/contact",
        },
      },
    ],
  },
  {
    slug: "businesses",
    title: "Businesses Overview",
    sections: [
      {
        sectionKey: "hero",
        label: "Hero",
        displayOrder: 0,
        data: {
          label: "Our Businesses",
          headingLine1: "Diverse businesses. ",
          headingLine2: "A common purpose.",
          description:
            "We started with industrial supply and grew into educational toys and everyday health essentials. Across all three businesses, we focus on supplying dependable products and building lasting customer relationships.",
        },
      },
      {
        sectionKey: "commitments",
        label: "Commitments",
        displayOrder: 1,
        data: {
          heading: "What our businesses have in common",
          items: [
            { title: "Quality and reliability", description: "We choose products with care and pay attention to the requirements each customer brings." },
            { title: "Integrity in business", description: "We keep conversations straightforward and take responsibility for the commitments we make." },
            { title: "Relationships that last", description: "We aim to earn repeat business by listening to customers and serving them well." },
          ],
        },
      },
      {
        sectionKey: "closing",
        label: "Closing Call to Action",
        displayOrder: 2,
        data: {
          heading: "Let’s discuss how we can work together.",
          description: "Get in touch about supply, distribution, or partnership opportunities.",
          ctaLabel: "Contact Us",
          ctaHref: "/contact",
        },
      },
    ],
  },
  {
    slug: "business-industrial",
    title: "Industrial Fasteners & Bearings",
    sections: [
      {
        sectionKey: "overview",
        label: "Overview & Offerings",
        displayOrder: 0,
        data: {
          category: "Industrial distribution",
          name: "Industrial Fasteners & Bearings",
          description:
            "We distribute stainless steel fasteners and bearings for industrial and commercial supply requirements. Fasteners and bearings were the consortium’s first lines of business.",
          image: "/businesses/industrial-fasteners.png",
          alt: "Stainless steel bolts and hex nuts arranged on a dark surface",
          enquiryHref: "/contact?business=industrial-fasteners-bearings",
          offerings: [
            { label: "Stainless steel fasteners", description: "A range that includes grade 304 stainless steel fasteners." },
            { label: "Bearings", description: "The company has handled brands including SKF, FAG, NBC and HCH." },
            { label: "Supply enquiries", description: "Discuss the fasteners and bearings your project or business needs." },
          ],
        },
      },
      {
        sectionKey: "hero",
        label: "Division Hero",
        displayOrder: 1,
        data: {
          category: "Industrial distribution",
          name: "Industrial Fasteners & Bearings",
          description: "Stainless steel fasteners and bearings for industrial and commercial supply requirements.",
          image: "/businesses/industrial-fasteners.png",
          alt: "Stainless steel bolts and hex nuts on a dark surface",
        },
      },
      {
        sectionKey: "detail",
        label: "Division Content",
        displayOrder: 2,
        data: {
          introHeading: "Our roots in industrial supply",
          intro:
            "Fasteners and bearings were the consortium’s first lines of business. Our work centres on distribution and on understanding what commercial and industrial customers need for their applications.",
          componentsHeading: "Fasteners and bearings",
          fastenersLabel: "Stainless steel fasteners",
          fastenersHeading: "Grade 304 fasteners",
          fasteners:
            "Our stainless steel range includes grade 304 fasteners. If your requirement specifies a material grade or a particular dimension, include it in your enquiry so the item can be discussed accurately.",
          bearingsLabel: "Industrial bearings",
          bearingsHeading: "Bearing enquiries",
          bearings:
            "SKF, FAG, NBC and HCH are bearing brands RV Brothers has handled. If you are replacing an existing bearing, share its reference or the application details when you enquire.",
          bearingImage: "/businesses/ball-bearing-reference.jpg",
          bearingImageAlt: "A metal ball bearing showing the rolling elements between two rings",
          commitmentsHeading: "Quality and supply commitments",
          commitments: [
            { title: "Understand the requirement", description: "Start with the application, component reference and quantities you need." },
            { title: "Keep supply discussions specific", description: "Discuss the grade, fit, and bearing reference for the requested components with our team." },
            { title: "Build reliable relationships", description: "We value product quality, clear communication and long-term customer relationships." },
          ],
        },
      },
      {
        sectionKey: "closing",
        label: "Enquiry CTA",
        displayOrder: 3,
        data: {
          heading: "Discuss your industrial supply requirements.",
          description: "Share the components and quantities you need so we can discuss your enquiry.",
          ctaLabel: "Contact Us",
          ctaHref: "/contact?business=industrial-fasteners-bearings",
        },
      },
    ],
  },
  {
    slug: "business-toys",
    title: "Educational Toys",
    sections: [
      {
        sectionKey: "overview",
        label: "Overview & Offerings",
        displayOrder: 0,
        data: {
          category: "Learning through play",
          name: "Educational Toys",
          description:
            "We distribute educational toys with a focus on Indian-made products. The range supports learning through play, giving children opportunities to explore, think creatively and build cognitive skills.",
          image: "/businesses/educational-toys.png",
          alt: "Colourful wooden puzzles, blocks and other educational toys",
          enquiryHref: "/contact?business=educational-toys",
          offerings: [
            { label: "Indian-made products", description: "A focus on educational toys from Made in India brands." },
            { label: "Learning and creativity", description: "Play-based products that encourage exploration and problem-solving." },
            { label: "Distribution enquiries", description: "Connect with us about educational toy supply and distribution." },
          ],
        },
      },
      {
        sectionKey: "hero",
        label: "Division Hero",
        displayOrder: 1,
        data: {
          category: "Learning through play",
          name: "Educational Toys",
          description: "We distribute educational toys with a focus on products made in India and the ways children learn through play.",
          image: "/businesses/learning-through-play.webp",
          alt: "A child and an adult placing wooden blocks together",
          illustrative: true,
        },
      },
      {
        sectionKey: "detail",
        label: "Division Content",
        displayOrder: 2,
        data: {
          introHeading: "Educational toy distribution",
          intro:
            "RV Brothers distributes educational toys with a focus on Indian-made products. The business places play at the centre of the range, with products intended to give children room to explore and learn.",
          learningHeading: "Learning through play",
          learning: [
            { title: "Explore through play", description: "Hands-on play gives children a chance to try, observe what happens and try again." },
            { title: "Make room for creativity", description: "Open-ended activities invite children to make choices and experiment with ideas." },
            { title: "Support cognitive development", description: "Educational play can encourage children to notice patterns, work through simple problems and think about different solutions." },
          ],
          distributionHeading: "A focus on Indian-made toys",
          distribution:
            "Our focus is on educational toys from Indian-made brands. For distribution enquiries, tell us about the audience and the type of learning or play experience you are looking for. We can discuss suitable options for your requirements.",
          distributionImage: "/businesses/educational-toys.png",
          distributionImageAlt: "An assortment of puzzles, blocks and wooden learning toys",
          distributionCaption: "Examples of educational play products.",
        },
      },
      {
        sectionKey: "closing",
        label: "Enquiry CTA",
        displayOrder: 3,
        data: {
          heading: "Talk to us about educational toy distribution.",
          description: "Get in touch to discuss your supply or distribution requirements.",
          ctaLabel: "Contact Us",
          ctaHref: "/contact?business=educational-toys",
        },
      },
    ],
  },
  {
    slug: "business-fmcg",
    title: "FMCG & Health Essentials",
    sections: [
      {
        sectionKey: "overview",
        label: "Overview & Offerings",
        displayOrder: 0,
        data: {
          category: "Consumer products",
          name: "FMCG & Health Essentials",
          description:
            "Our consumer goods business includes Greenbae, our own health essentials brand, and products from associated brands such as MICAE. We focus on product quality and on serving customers through a carefully selected range.",
          image: "/businesses/fmcg.png",
          alt: "Fresh and ground ginger arranged on a wooden board",
          enquiryHref: "/contact?business=fmcg-health-essentials",
          productsHref: "/businesses/fmcg-health-essentials#products",
          offerings: [
            { label: "Greenbae", description: "Our own range includes Greenbae Nutri Mix and Greenbae Veggie Vitals." },
            { label: "Associated products", description: "The consumer portfolio also includes MICAE Ginger Can and Hairoca Pure Ayurvedic Hair Oil." },
          ],
        },
      },
      {
        sectionKey: "hero",
        label: "Division Hero",
        displayOrder: 1,
        data: {
          category: "Consumer products",
          name: "FMCG & Health Essentials",
          description: "Everyday consumer goods and health essentials, including our own Greenbae brand and products from associated brands.",
          image: "/businesses/fmcg.png",
          alt: "Fresh ginger and ground ginger on a wooden board",
        },
      },
      {
        sectionKey: "detail",
        label: "Division Content",
        displayOrder: 2,
        data: {
          introHeading: "Our consumer goods business",
          intro:
            "The consumer business brings together everyday products and health essentials. Greenbae is RV Brothers’ own brand. The portfolio also includes products sold under other brand names.",
          greenbaeLabel: "Our own brand",
          greenbaeHeading: "Greenbae",
          greenbae:
            "RV Brothers developed Greenbae as its own health essentials line. Greenbae Nutri Mix and Veggie Vitals are part of that range.",
          greenbaeImage: "/products/greenbae-veggie-vitals-pack.avif",
          greenbaeImageAlt: "Greenbae Veggie Vitals primary product photo",
          associatedHeading: "Associated brands and products",
          associated: [
            { title: "MICAE", description: "The consortium expanded its consumer business through an association with MICAE. MICAE Ginger Can appears in the existing product portfolio." },
            { title: "Hairoca", description: "Hairoca Pure Ayurvedic Hair Oil is listed in the consumer portfolio under the Hairoca name." },
          ],
          productsHeading: "Our Products",
          productsCtaLabel: "Explore Products",
          productsCtaHref: "/#products",
          commitmentHeading: "Quality and customer commitment",
          commitment:
            "We focus on the quality of the products we offer and on helping customers identify the items and pack sizes that suit their needs.",
        },
      },
      {
        sectionKey: "closing",
        label: "Enquiry CTA",
        displayOrder: 3,
        data: {
          heading: "Get in touch about our consumer range.",
          description: "Talk to us about Greenbae, other products in our portfolio, or distribution enquiries.",
          ctaLabel: "Contact Us",
          ctaHref: "/contact?business=fmcg-health-essentials",
        },
      },
    ],
  },
];
