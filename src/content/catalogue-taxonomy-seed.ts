import type {
  CatalogueBrand,
  CatalogueCategory,
  CatalogueCategoryRequest,
  CatalogueFilter,
  CatalogueProduct,
} from "@/domain/catalogue";
import { slugify } from "@/domain/catalogue";

/**
 * Rexyl Textile Ltd. 6-Parent B2B Apparel, Workwear & Textile Catalogue Taxonomy.
 *
 * Strictly aligned with Rexyl's garment & textile sourcing model:
 *  - Exactly 6 valid Parent Categories (depth 1)
 *  - 18 Child Subcategories (depth 2)
 *  - 48 Product Types (depth 3)
 *  - 72 total relevant taxonomy nodes — zero irrelevant non-apparel clutter
 *  - Independent Brand/Programme entities and Common + Category-specific Filter Facets
 *  - Dedicated per-product imagery with full Color × Size SKU variation matrices
 */

type RootDef = {
  id: string;
  name: string;
  slug: string;
  sourceUrl: string;
  imageSearchQuery: string;
  imageUrl: string;
  imageAlt: string;
  description: string;
  children: Record<string, readonly string[]>;
};

const TAXONOMY_TREE: readonly RootDef[] = [
  {
    id: "cat-knits",
    name: "Knits & Jersey",
    slug: "knits",
    sourceUrl: "/catalogue?category=cat-knits",
    imageSearchQuery: "Rexyl piqué polo shirts heavy jersey tees hoodies knits",
    imageUrl: "/images/cat-knits.webp",
    imageAlt: "Folded combed cotton piqué polos and knitwear",
    description: "Combed cotton polos, heavyweight jersey tees, brushed fleece sweatshirts, hoodies and active knits.",
    children: {
      "Polo Shirts": ["Short Sleeve Polo", "Long Sleeve Polo", "Organic Piqué Polo"],
      "T-Shirts": ["Heavyweight Jersey Tee", "Long Sleeve Tee", "Performance Active Tee", "Organic Cotton Tee"],
      "Sweatshirts & Hoodies": ["Crewneck Sweatshirt", "Full-Zip Hoodie", "Pullover Hoodie", "Brushed Fleece"],
      "Base Layers & Active": ["Thermal Uppers", "Thermal Bottoms"],
    },
  },
  {
    id: "cat-woven",
    name: "Woven Apparel",
    slug: "woven",
    sourceUrl: "/catalogue?category=cat-woven",
    imageSearchQuery: "Rexyl woven oxford shirts chinos technical outerwear jackets",
    imageUrl: "/images/cat-woven.webp",
    imageAlt: "Tailored woven twill shirting, chinos and structured jackets",
    description: "Oxford and poplin shirting, service chinos, overshirts and technical seam-sealed outerwear.",
    children: {
      "Shirts & Blouses": ["Oxford Dress Shirts", "Poplin Business Shirts", "Work Overshirts", "Twill Casual Shirts"],
      "Trousers & Chinos": ["Service Trousers", "Stretch Chinos", "Cargo & Utility Shorts"],
      "Outerwear & Jackets": ["Shell & Softshell Jackets", "Light Padded Jackets", "3-in-1 All-Weather Jackets", "Insulated Winter Parkas"],
    },
  },
  {
    id: "cat-workwear",
    name: "Workwear & Hi-Vis",
    slug: "workwear",
    sourceUrl: "/catalogue?category=cat-workwear",
    imageSearchQuery: "Rexyl industrial workwear craftsmen trousers EN ISO 20471 Hi-Vis",
    imageUrl: "/images/cat-workwear.webp",
    imageAlt: "Industrial workwear, hi-vis protective vests and weather shells",
    description: "Craftsmen stretch trousers, EN ISO 20471 high-visibility apparel, EN 343 shells and industrial uniforms.",
    children: {
      "Craftsmen & Utility": ["Craftsmen Trousers", "Bib Overalls", "Service Vests", "Work Tunics"],
      "High-Visibility (EN ISO 20471)": ["Hi-Vis Safety Vests", "Hi-Vis Shell Jackets", "Hi-Vis Work Trousers", "Hi-Vis Polo & Tees"],
      "Technical & Protective": ["EN 343 Waterproof Rainwear", "Flame-Retardant / Arc-Ready", "Chefs & Hospitality Coats"],
    },
  },
  {
    id: "cat-denim",
    name: "Denim & Utility",
    slug: "denim",
    sourceUrl: "/catalogue?category=cat-denim",
    imageSearchQuery: "Rexyl 13oz ring-spun stretch work denim selvedge jeans",
    imageUrl: "/images/cat-denim.webp",
    imageAlt: "Indigo ring-spun utility work denim fabric and jeans",
    description: "Ring-spun work denim, comfort-stretch carpenter jeans, trucker jackets and low-water ozone wash lines.",
    children: {
      "Work & Utility Denim": ["Comfort-Stretch Work Jeans", "Carpenter & Holster Jeans", "Heavyweight Selvedge Denim"],
      "Denim Outerwear & Tops": ["Denim Trucker Jackets", "Chambray & Denim Shirts"],
      "Low-Impact Wash Lines": ["Ozone & Enzyme Rinse", "Laser-Finished Denim"],
    },
  },
  {
    id: "cat-sweaters",
    name: "Sweaters & Flat Knit",
    slug: "sweaters",
    sourceUrl: "/catalogue?category=cat-sweaters",
    imageSearchQuery: "Rexyl 12-gauge combed cotton wool crewneck cardigan sweaters",
    imageUrl: "/images/cat-sweaters.webp",
    imageAlt: "Fully-fashioned 12-gauge flat-knit corporate sweaters",
    description: "Fully-fashioned 12-gauge and heavy-gauge pullovers, cardigans, zip knits and corporate layering.",
    children: {
      "Pullovers & Crewnecks": ["12-Gauge Fine-Knit Crewneck", "Heavy-Gauge Fisherman Knit", "Cotton-Wool Blend Pullover"],
      "Cardigans & Zip Knits": ["Full-Zip Knit Cardigan", "Half-Zip Quarter Knit"],
      "Corporate & Uniform Knits": ["V-Neck Layering Knit", "Crew & Institutional Sweaters"],
    },
  },
  {
    id: "cat-home-accessories",
    name: "Home Textiles & Accessories",
    slug: "home-accessories",
    sourceUrl: "/catalogue?category=cat-home-accessories",
    imageSearchQuery: "Rexyl 550 GSM terry hospitality towels GOTS organic cotton aprons",
    imageUrl: "/images/cat-terry-towels.webp",
    imageAlt: "Ring-spun hospitality terry towels and certified cotton textiles",
    description: "Commercial terry towels, bathrobes, GOTS organic & Fair-Trade traceable basics, socks, headwear and aprons.",
    children: {
      "Terry & Hospitality Towels": ["Bath Towels (500–600 GSM)", "Hand & Gym Towels", "Hospitality Bathrobes"],
      "Certified Sustainable Programmes": ["GOTS Organic Cotton Range", "Fair-Trade Traceable Basics", "GRS Recycled Fibre Lines"],
      "Apparel Accessories": ["Work & Crew Socks", "Caps & Knit Beanies", "Canvas Aprons & Bags"],
    },
  },
];

export function buildSeedCategories(nowIso: string): CatalogueCategory[] {
  const rows: CatalogueCategory[] = [];
  let rootSort = 10;

  for (const root of TAXONOMY_TREE) {
    rows.push({
      id: root.id,
      parentId: null,
      name: root.name,
      sourceLabel: root.name,
      slug: root.slug,
      depth: 1,
      nodeType: "root",
      description: root.description,
      sortOrder: rootSort,
      isVisible: true,
      imageUrl: root.imageUrl,
      imageAlt: root.imageAlt,
      bannerUrl: root.imageUrl,
      sourceUrl: root.sourceUrl,
      imageSearchQuery: root.imageSearchQuery,
      deletedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    rootSort += 10;

    let subSort = 10;
    for (const [subName, productTypes] of Object.entries(root.children)) {
      const subSlug = slugify(subName);
      const subId = `${root.id}-${subSlug}`;
      rows.push({
        id: subId,
        parentId: root.id,
        name: subName,
        sourceLabel: subName,
        slug: subSlug,
        depth: 2,
        nodeType: "subcategory",
        description: null,
        sortOrder: subSort,
        isVisible: true,
        imageUrl: null,
        imageAlt: null,
        bannerUrl: null,
        sourceUrl: root.sourceUrl,
        imageSearchQuery: null,
        deletedAt: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      subSort += 10;

      let typeSort = 10;
      for (const typeName of productTypes) {
        const typeSlug = slugify(typeName);
        const typeId = `${subId}-${typeSlug}`;
        rows.push({
          id: typeId,
          parentId: subId,
          name: typeName,
          sourceLabel: typeName,
          slug: typeSlug,
          depth: 3,
          nodeType: "product_type",
          description: null,
          sortOrder: typeSort,
          isVisible: true,
          imageUrl: null,
          imageAlt: null,
          bannerUrl: null,
          sourceUrl: root.sourceUrl,
          imageSearchQuery: null,
          deletedAt: null,
          createdAt: nowIso,
          updatedAt: nowIso,
        });
        typeSort += 10;
      }
    }
  }

  return rows;
}

export function buildSeedBrands(nowIso: string): CatalogueBrand[] {
  return [
    {
      id: "brand-rexyl-core",
      name: "Rexyl Core",
      slug: "rexyl-core",
      logoUrl: null,
      website: null,
      description: "Essential corporate polos, jersey tees, woven shirting and flat-knit layering programmes.",
      isActive: true,
      deletedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: "brand-rexyl-workpro",
      name: "Rexyl WorkPro",
      slug: "rexyl-workpro",
      logoUrl: null,
      website: null,
      description: "Industrial craftsmen workwear, EN 343 waterproof shells and EN ISO 20471 Hi-Vis apparel.",
      isActive: true,
      deletedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: "brand-rexyl-ecotrace",
      name: "Rexyl EcoTrace",
      slug: "rexyl-ecotrace",
      logoUrl: null,
      website: null,
      description: "GOTS organic cotton, GRS recycled polyester and Fair-Trade-aligned traceable collections.",
      isActive: true,
      deletedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: "brand-rexyl-denim",
      name: "Rexyl Heritage Denim",
      slug: "rexyl-heritage-denim",
      logoUrl: null,
      website: null,
      description: "Ring-spun stretch utility denim, carpenter trousers and low-water ozone wash lines.",
      isActive: true,
      deletedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: "brand-rexyl-hospitality",
      name: "Rexyl Hospitality",
      slug: "rexyl-hospitality",
      logoUrl: null,
      website: null,
      description: "Commercial 500–600 GSM terry towels, bathrobes, aprons and institutional textiles.",
      isActive: true,
      deletedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];
}

export function buildSeedFilters(nowIso: string): CatalogueFilter[] {
  const defs: Array<{
    id: string;
    code: string;
    label: string;
    categoryId: string | null;
    inputType: CatalogueFilter["inputType"];
    options: string[];
    sortOrder: number;
  }> = [
    // Common global facets
    { id: "flt-common-brand", code: "brand", label: "Programme / Line", categoryId: null, inputType: "multi_select", options: ["Rexyl Core", "Rexyl WorkPro", "Rexyl EcoTrace", "Rexyl Heritage Denim", "Rexyl Hospitality"], sortOrder: 10 },
    { id: "flt-common-colors", code: "colors", label: "Color", categoryId: null, inputType: "multi_select", options: ["Black", "Navy", "Charcoal", "White", "HiVis Yellow", "HiVis Orange", "Forest Green", "Indigo Denim", "Slate Grey", "Sand", "Olive"], sortOrder: 20 },
    { id: "flt-common-size", code: "size", label: "Size", categoryId: null, inputType: "multi_select", options: ["XS", "S", "M", "L", "XL", "XXL", "3XL", "30/32", "32/32", "34/32", "36/32", "50x100", "70x140"], sortOrder: 30 },
    { id: "flt-common-user", code: "user", label: "User / Fit", categoryId: null, inputType: "multi_select", options: ["Unisex", "Men", "Women"], sortOrder: 40 },
    { id: "flt-common-cert", code: "certified_materials", label: "Certified Materials", categoryId: null, inputType: "multi_select", options: ["OEKO-TEX Standard 100", "GOTS Organic Cotton", "GRS Recycled Polyester", "Fair-Trade Aligned"], sortOrder: 50 },
    { id: "flt-common-new", code: "new_arrival", label: "New Arrivals", categoryId: null, inputType: "boolean", options: ["Yes"], sortOrder: 60 },
    // Category-specific facets
    { id: "flt-workwear-class", code: "classification", label: "EN Safety Standard", categoryId: "cat-workwear", inputType: "multi_select", options: ["EN 343 Waterproof", "EN ISO 20471 Class 2", "EN ISO 20471 Class 3", "EN ISO 11612 FR", "Industrial Wash 60°C"], sortOrder: 70 },
    { id: "flt-knits-gsm", code: "fabric_weight", label: "Fabric Weight (GSM)", categoryId: "cat-knits", inputType: "multi_select", options: ["160–190 GSM", "200–240 GSM", "280–360 GSM Fleece"], sortOrder: 80 },
    { id: "flt-denim-wash", code: "wash_finish", label: "Wash Route", categoryId: "cat-denim", inputType: "multi_select", options: ["Raw / Unwashed", "Ozone & Enzyme Rinse", "Laser Whiskering"], sortOrder: 90 },
    { id: "flt-sweaters-gauge", code: "knit_gauge", label: "Knit Gauge", categoryId: "cat-sweaters", inputType: "multi_select", options: ["12G Fine Knit", "7G Mid Gauge", "5G Heavy Gauge"], sortOrder: 100 },
  ];

  return defs.map((d) => ({
    ...d,
    isActive: true,
    createdAt: nowIso,
    updatedAt: nowIso,
  }));
}

export function buildSeedProducts(nowIso: string): CatalogueProduct[] {
  return [
    {
      id: "prod-shell-jkt-001",
      sku: "RX-WP-410",
      name: "Nordic 3-Layer Waterproof Shell Jacket",
      slug: "nordic-3-layer-waterproof-shell-jacket",
      categoryId: "cat-workwear-technical-protective-en-343-waterproof-rainwear",
      brandId: "brand-rexyl-workpro",
      description: "Seam-sealed 3-layer GRS recycled mechanical-stretch shell jacket engineered for Nordic outdoor and industrial site crews.",
      technicalSpecs: {
        "Fabric weight": "210 GSM 3-layer mechanical stretch",
        "Water column": "15,000 mm · EN 343 4:4",
        "Composition": "100% GRS recycled polyester",
        "Construction": "20 mm taped seams, AquaGuard storm zips, articulated elbows",
      },
      attributes: {
        colors: ["Black", "Navy", "Forest Green", "Charcoal"],
        size: ["XS", "S", "M", "L", "XL", "XXL", "3XL"],
        user: ["Unisex"],
        classification: ["EN 343 Waterproof"],
        certified_materials: ["GRS Recycled Polyester", "OEKO-TEX Standard 100"],
        new_arrival: ["Yes"],
      },
      status: "PUBLISHED",
      isVisible: true,
      stockStatus: "IN_STOCK",
      stockQuantity: 640,
      images: [
        {
          id: "img-shj-1",
          imageUrl: "/images/catalogue/shell-jacket.jpg",
          imageAlt: "Nordic 3-Layer Waterproof Shell Jacket front view",
          imageSourceUrl: null,
          sortOrder: 0,
          isPrimary: true,
          updatedAt: nowIso,
        },
        {
          id: "img-shj-2",
          imageUrl: "/images/cat-workwear.webp",
          imageAlt: "Workwear shell textile detail",
          imageSourceUrl: null,
          sortOrder: 1,
          isPrimary: false,
          updatedAt: nowIso,
        },
      ],
      variants: [
        { id: "var-shj-blk-s", sku: "RX-WP-410-BLK-S", color: "Black", size: "S", stockQuantity: 90, stockStatus: "IN_STOCK", attributes: {} },
        { id: "var-shj-blk-m", sku: "RX-WP-410-BLK-M", color: "Black", size: "M", stockQuantity: 120, stockStatus: "IN_STOCK", attributes: {} },
        { id: "var-shj-blk-l", sku: "RX-WP-410-BLK-L", color: "Black", size: "L", stockQuantity: 180, stockStatus: "IN_STOCK", attributes: {} },
        { id: "var-shj-blk-xl", sku: "RX-WP-410-BLK-XL", color: "Black", size: "XL", stockQuantity: 70, stockStatus: "IN_STOCK", attributes: {} },
        { id: "var-shj-nvy-m", sku: "RX-WP-410-NVY-M", color: "Navy", size: "M", stockQuantity: 45, stockStatus: "IN_STOCK", attributes: {} },
        { id: "var-shj-nvy-l", sku: "RX-WP-410-NVY-L", color: "Navy", size: "L", stockQuantity: 75, stockStatus: "IN_STOCK", attributes: {} },
        { id: "var-shj-nvy-xl", sku: "RX-WP-410-NVY-XL", color: "Navy", size: "XL", stockQuantity: 60, stockStatus: "IN_STOCK", attributes: {} },
        { id: "var-shj-fgn-l", sku: "RX-WP-410-FGN-L", color: "Forest Green", size: "L", stockQuantity: 35, stockStatus: "LOW_STOCK", attributes: {} },
        { id: "var-shj-chr-xl", sku: "RX-WP-410-CHR-XL", color: "Charcoal", size: "XL", stockQuantity: 0, stockStatus: "MADE_TO_ORDER", attributes: {} },
      ],
      createdBy: null,
      updatedBy: null,
      deletedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: "prod-hivis-vest-004",
      sku: "RX-WP-302",
      name: "EN ISO 20471 Class 2 Segmented Hi-Vis Vest",
      slug: "en-iso-20471-class-2-segmented-hi-vis-vest",
      categoryId: "cat-workwear-high-visibility-en-iso-20471-hi-vis-safety-vests",
      brandId: "brand-rexyl-workpro",
      description: "Breathable warp-knit mesh high-visibility safety vest with 50 mm segmented reflective bands, contrast charcoal hem and ID pocket.",
      technicalSpecs: {
        "Standard": "EN ISO 20471 Class 2",
        "Fabric": "135 GSM breathable warp-knit polyester mesh",
        "Reflective": "50 mm segmented heat-transfer reflective bands",
      },
      attributes: {
        colors: ["HiVis Yellow", "HiVis Orange"],
        size: ["S", "M", "L", "XL", "XXL", "3XL"],
        user: ["Unisex"],
        classification: ["EN ISO 20471 Class 2"],
        certified_materials: ["OEKO-TEX Standard 100"],
        new_arrival: ["Yes"],
      },
      status: "PUBLISHED",
      isVisible: true,
      stockStatus: "LOW_STOCK",
      stockQuantity: 115,
      images: [
        {
          id: "img-hvv-1",
          imageUrl: "/images/catalogue/hivis-vest.jpg",
          imageAlt: "EN ISO 20471 Class 2 Segmented Hi-Vis Vest studio view",
          imageSourceUrl: null,
          sortOrder: 0,
          isPrimary: true,
          updatedAt: nowIso,
        },
      ],
      variants: [
        { id: "var-hvv-ylw-m", sku: "RX-WP-302-YLW-M", color: "HiVis Yellow", size: "M", stockQuantity: 35, stockStatus: "LOW_STOCK", attributes: {} },
        { id: "var-hvv-ylw-l", sku: "RX-WP-302-YLW-L", color: "HiVis Yellow", size: "L", stockQuantity: 50, stockStatus: "LOW_STOCK", attributes: {} },
        { id: "var-hvv-org-xl", sku: "RX-WP-302-ORG-XL", color: "HiVis Orange", size: "XL", stockQuantity: 30, stockStatus: "LOW_STOCK", attributes: {} },
      ],
      createdBy: null,
      updatedBy: null,
      deletedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: "prod-craftsmen-tr-002",
      sku: "RX-WP-220",
      name: "4-Way Stretch Craftsmen Work Trousers",
      slug: "4-way-stretch-craftsmen-work-trousers",
      categoryId: "cat-workwear-craftsmen-utility-craftsmen-trousers",
      brandId: "brand-rexyl-workpro",
      description: "Reinforced holster-pocket craftsmen work trousers with Cordura 500D knee pockets, articulated stretch panels and 60°C wash durability.",
      technicalSpecs: {
        "Main fabric": "260 GSM 65/35 poly-cotton twill + 4-way stretch gussets",
        "Reinforcement": "Cordura 500D knee & hem guards",
        "Wash care": "60°C industrial wash tested",
      },
      attributes: {
        colors: ["Black", "Charcoal", "Navy"],
        size: ["S", "M", "L", "XL", "XXL", "3XL"],
        user: ["Men"],
        classification: ["Industrial Wash 60°C"],
        certified_materials: ["OEKO-TEX Standard 100"],
      },
      status: "PUBLISHED",
      isVisible: true,
      stockStatus: "IN_STOCK",
      stockQuantity: 455,
      images: [
        {
          id: "img-crt-1",
          imageUrl: "/images/cat-workwear.webp",
          imageAlt: "4-Way Stretch Craftsmen Work Trousers technical workwear view",
          imageSourceUrl: null,
          sortOrder: 0,
          isPrimary: true,
          updatedAt: nowIso,
        },
        {
          id: "img-crt-2",
          imageUrl: "/images/cat-woven.webp",
          imageAlt: "Twill workwear weave structure",
          imageSourceUrl: null,
          sortOrder: 1,
          isPrimary: false,
          updatedAt: nowIso,
        },
      ],
      variants: [
        { id: "var-crt-blk-m", sku: "RX-WP-220-BLK-M", color: "Black", size: "M", stockQuantity: 85, stockStatus: "IN_STOCK", attributes: {} },
        { id: "var-crt-blk-l", sku: "RX-WP-220-BLK-L", color: "Black", size: "L", stockQuantity: 190, stockStatus: "IN_STOCK", attributes: {} },
        { id: "var-crt-chr-l", sku: "RX-WP-220-CHR-L", color: "Charcoal", size: "L", stockQuantity: 60, stockStatus: "IN_STOCK", attributes: {} },
        { id: "var-crt-chr-xl", sku: "RX-WP-220-CHR-XL", color: "Charcoal", size: "XL", stockQuantity: 120, stockStatus: "IN_STOCK", attributes: {} },
        { id: "var-crt-nvy-xl", sku: "RX-WP-220-NVY-XL", color: "Navy", size: "XL", stockQuantity: 0, stockStatus: "MADE_TO_ORDER", attributes: {} },
      ],
      createdBy: null,
      updatedBy: null,
      deletedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: "prod-polo-ss-003",
      sku: "RX-KN-105",
      name: "Heavyweight Organic Piqué Polo Shirt",
      slug: "heavyweight-organic-pique-polo-shirt",
      categoryId: "cat-knits-polo-shirts-organic-pique-polo",
      brandId: "brand-rexyl-ecotrace",
      description: "Combed 220 GSM organic cotton piqué corporate polo with double-tipped flat-knit rib collar, pre-shrunk stability and embroidery-ready chest.",
      technicalSpecs: {
        "Fabric weight": "220 GSM combed cotton piqué",
        "Composition": "100% GOTS certified organic cotton",
        "Collar": "Double-tipped flat-knit rib",
        "Decoration": "Chest embroidery & screen print tested",
      },
      attributes: {
        colors: ["Navy", "White", "Black", "Forest Green", "Slate Grey"],
        size: ["XS", "S", "M", "L", "XL", "XXL", "3XL"],
        user: ["Unisex"],
        certified_materials: ["GOTS Organic Cotton", "OEKO-TEX Standard 100"],
        new_arrival: ["Yes"],
      },
      status: "PUBLISHED",
      isVisible: true,
      stockStatus: "IN_STOCK",
      stockQuantity: 1420,
      images: [
        {
          id: "img-plo-1",
          imageUrl: "/images/cat-knits.webp",
          imageAlt: "Heavyweight Organic Piqué Polo Shirt folded collars",
          imageSourceUrl: null,
          sortOrder: 0,
          isPrimary: true,
          updatedAt: nowIso,
        },
        {
          id: "img-plo-2",
          imageUrl: "/images/cat-organic-cotton.webp",
          imageAlt: "Organic cotton piqué knit texture",
          imageSourceUrl: null,
          sortOrder: 1,
          isPrimary: false,
          updatedAt: nowIso,
        },
      ],
      variants: [
        { id: "var-plo-nvy-s", sku: "RX-KN-105-NVY-S", color: "Navy", size: "S", stockQuantity: 210, stockStatus: "IN_STOCK", attributes: {} },
        { id: "var-plo-nvy-m", sku: "RX-KN-105-NVY-M", color: "Navy", size: "M", stockQuantity: 450, stockStatus: "IN_STOCK", attributes: {} },
        { id: "var-plo-wht-l", sku: "RX-KN-105-WHT-L", color: "White", size: "L", stockQuantity: 500, stockStatus: "IN_STOCK", attributes: {} },
        { id: "var-plo-blk-xl", sku: "RX-KN-105-BLK-XL", color: "Black", size: "XL", stockQuantity: 180, stockStatus: "IN_STOCK", attributes: {} },
        { id: "var-plo-fgn-l", sku: "RX-KN-105-FGN-L", color: "Forest Green", size: "L", stockQuantity: 80, stockStatus: "IN_STOCK", attributes: {} },
      ],
      createdBy: null,
      updatedBy: null,
      deletedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: "prod-organic-tee-012",
      sku: "RX-ET-190",
      name: "GOTS Organic & Fair-Trade Heavy Jersey Tee",
      slug: "gots-organic-fair-trade-heavy-jersey-tee",
      categoryId: "cat-knits-t-shirts-organic-cotton-tee",
      brandId: "brand-rexyl-ecotrace",
      description: "190 GSM ring-spun organic single-jersey tee produced on traceable Fair-Trade-aligned lines with reinforced shoulder taping.",
      technicalSpecs: {
        "Fabric weight": "190 GSM ring-spun single jersey",
        "Composition": "100% GOTS organic combed cotton",
        "Neckline": "1×1 rib collar with elastane",
        "Traceability": "Lot-level yarn & dye-house records",
      },
      attributes: {
        colors: ["White", "Black", "Navy", "Sand", "Forest Green"],
        size: ["XS", "S", "M", "L", "XL", "XXL"],
        user: ["Unisex"],
        certified_materials: ["GOTS Organic Cotton", "Fair-Trade Aligned", "OEKO-TEX Standard 100"],
        new_arrival: ["Yes"],
      },
      status: "PUBLISHED",
      isVisible: true,
      stockStatus: "IN_STOCK",
      stockQuantity: 1850,
      images: [
        {
          id: "img-org-1",
          imageUrl: "/images/cat-organic-cotton.webp",
          imageAlt: "GOTS Organic Heavy Jersey T-Shirt cotton fabric",
          imageSourceUrl: null,
          sortOrder: 0,
          isPrimary: true,
          updatedAt: nowIso,
        },
        {
          id: "img-org-2",
          imageUrl: "/images/cat-fair-trade.webp",
          imageAlt: "Traceable Fair-Trade cotton programme",
          imageSourceUrl: null,
          sortOrder: 1,
          isPrimary: false,
          updatedAt: nowIso,
        },
      ],
      variants: [
        { id: "var-org-wht-m", sku: "RX-ET-190-WHT-M", color: "White", size: "M", stockQuantity: 600, stockStatus: "IN_STOCK", attributes: {} },
        { id: "var-org-blk-l", sku: "RX-ET-190-BLK-L", color: "Black", size: "L", stockQuantity: 550, stockStatus: "IN_STOCK", attributes: {} },
        { id: "var-org-nvy-l", sku: "RX-ET-190-NVY-L", color: "Navy", size: "L", stockQuantity: 350, stockStatus: "IN_STOCK", attributes: {} },
        { id: "var-org-snd-s", sku: "RX-ET-190-SND-S", color: "Sand", size: "S", stockQuantity: 200, stockStatus: "IN_STOCK", attributes: {} },
        { id: "var-org-fgn-xl", sku: "RX-ET-190-FGN-XL", color: "Forest Green", size: "XL", stockQuantity: 150, stockStatus: "IN_STOCK", attributes: {} },
      ],
      createdBy: null,
      updatedBy: null,
      deletedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: "prod-woven-oxford-006",
      sku: "RX-WV-145",
      name: "Easy-Care Combed Oxford Corporate Shirt",
      slug: "easy-care-combed-oxford-corporate-shirt",
      categoryId: "cat-woven-shirts-blouses-oxford-dress-shirts",
      brandId: "brand-rexyl-core",
      description: "145 GSM 2-ply combed cotton Oxford shirt with wrinkle-resistant finish, felled side seams and crisp button-down collar.",
      technicalSpecs: {
        "Fabric weight": "145 GSM 2-ply Oxford weave",
        "Composition": "100% combed long-staple cotton",
        "Finish": "Easy-care low-crease treatment",
      },
      attributes: {
        colors: ["White", "Navy", "Slate Grey", "Black"],
        size: ["XS", "S", "M", "L", "XL", "XXL"],
        user: ["Unisex"],
        certified_materials: ["OEKO-TEX Standard 100"],
      },
      status: "PUBLISHED",
      isVisible: true,
      stockStatus: "IN_STOCK",
      stockQuantity: 760,
      images: [
        {
          id: "img-oxf-1",
          imageUrl: "/images/cat-woven.webp",
          imageAlt: "Easy-Care Combed Oxford Corporate Shirt woven detail",
          imageSourceUrl: null,
          sortOrder: 0,
          isPrimary: true,
          updatedAt: nowIso,
        },
      ],
      variants: [
        { id: "var-oxf-wht-m", sku: "RX-WV-145-WHT-M", color: "White", size: "M", stockQuantity: 280, stockStatus: "IN_STOCK", attributes: {} },
        { id: "var-oxf-wht-l", sku: "RX-WV-145-WHT-L", color: "White", size: "L", stockQuantity: 240, stockStatus: "IN_STOCK", attributes: {} },
        { id: "var-oxf-nvy-l", sku: "RX-WV-145-NVY-L", color: "Navy", size: "L", stockQuantity: 150, stockStatus: "IN_STOCK", attributes: {} },
        { id: "var-oxf-slt-xl", sku: "RX-WV-145-SLT-XL", color: "Slate Grey", size: "XL", stockQuantity: 90, stockStatus: "IN_STOCK", attributes: {} },
      ],
      createdBy: null,
      updatedBy: null,
      deletedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: "prod-denim-jean-010",
      sku: "RX-DN-130",
      name: "13 oz Comfort-Stretch Utility Work Denim",
      slug: "13-oz-comfort-stretch-utility-work-denim",
      categoryId: "cat-denim-work-utility-denim-comfort-stretch-work-jeans",
      brandId: "brand-rexyl-denim",
      description: "Enzyme-washed 13 oz ring-spun stretch work denim with triple-stitched outseams, reinforced bar-tacks and low-impact ozone wash.",
      technicalSpecs: {
        "Fabric weight": "13 oz (440 GSM) ring-spun denim",
        "Composition": "98% cotton / 2% elastane",
        "Wash route": "Low-water ozone & enzyme rinse",
        "Hardware": "YKK brass zip fly & copper rivets",
      },
      attributes: {
        colors: ["Indigo Denim", "Black", "Slate Grey"],
        size: ["30/32", "32/32", "34/32", "36/32"],
        user: ["Men"],
        certified_materials: ["OEKO-TEX Standard 100"],
        new_arrival: ["Yes"],
      },
      status: "PUBLISHED",
      isVisible: true,
      stockStatus: "IN_STOCK",
      stockQuantity: 540,
      images: [
        {
          id: "img-dnm-1",
          imageUrl: "/images/cat-denim.webp",
          imageAlt: "13 oz Comfort-Stretch Utility Work Denim indigo weave",
          imageSourceUrl: null,
          sortOrder: 0,
          isPrimary: true,
          updatedAt: nowIso,
        },
      ],
      variants: [
        { id: "var-dnm-ind-32", sku: "RX-DN-130-IND-32", color: "Indigo Denim", size: "32/32", stockQuantity: 220, stockStatus: "IN_STOCK", attributes: {} },
        { id: "var-dnm-ind-34", sku: "RX-DN-130-IND-34", color: "Indigo Denim", size: "34/32", stockQuantity: 180, stockStatus: "IN_STOCK", attributes: {} },
        { id: "var-dnm-blk-32", sku: "RX-DN-130-BLK-32", color: "Black", size: "32/32", stockQuantity: 90, stockStatus: "IN_STOCK", attributes: {} },
        { id: "var-dnm-slt-34", sku: "RX-DN-130-SLT-34", color: "Slate Grey", size: "34/32", stockQuantity: 50, stockStatus: "IN_STOCK", attributes: {} },
      ],
      createdBy: null,
      updatedBy: null,
      deletedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: "prod-merino-crew-011",
      sku: "RX-SW-12G",
      name: "12-Gauge Combed Cotton-Wool Crewneck Sweater",
      slug: "12-gauge-combed-cotton-wool-crewneck-sweater",
      categoryId: "cat-sweaters-pullovers-crewnecks-12-gauge-fine-knit-crewneck",
      brandId: "brand-rexyl-core",
      description: "Fully-fashioned 12-gauge flat-knit corporate crewneck sweater with anti-pilling finish and shape-retaining tubular rib trims.",
      technicalSpecs: {
        "Gauge": "12G fully-fashioned flat knit",
        "Composition": "70% combed cotton / 30% extra-fine wool",
        "Finish": "Anti-pilling enzyme wash",
      },
      attributes: {
        colors: ["Navy", "Charcoal", "Sand", "Olive"],
        size: ["S", "M", "L", "XL", "XXL"],
        user: ["Unisex"],
        certified_materials: ["OEKO-TEX Standard 100"],
      },
      status: "PUBLISHED",
      isVisible: true,
      stockStatus: "IN_STOCK",
      stockQuantity: 380,
      images: [
        {
          id: "img-knt-1",
          imageUrl: "/images/cat-sweaters.webp",
          imageAlt: "12-Gauge Combed Cotton-Wool Crewneck Sweater knit structure",
          imageSourceUrl: null,
          sortOrder: 0,
          isPrimary: true,
          updatedAt: nowIso,
        },
      ],
      variants: [
        { id: "var-knt-nvy-m", sku: "RX-SW-12G-NVY-M", color: "Navy", size: "M", stockQuantity: 130, stockStatus: "IN_STOCK", attributes: {} },
        { id: "var-knt-chr-l", sku: "RX-SW-12G-CHR-L", color: "Charcoal", size: "L", stockQuantity: 120, stockStatus: "IN_STOCK", attributes: {} },
        { id: "var-knt-snd-l", sku: "RX-SW-12G-SND-L", color: "Sand", size: "L", stockQuantity: 75, stockStatus: "IN_STOCK", attributes: {} },
        { id: "var-knt-olv-xl", sku: "RX-SW-12G-OLV-XL", color: "Olive", size: "XL", stockQuantity: 55, stockStatus: "IN_STOCK", attributes: {} },
      ],
      createdBy: null,
      updatedBy: null,
      deletedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: "prod-towel-terry-009",
      sku: "RX-HS-550",
      name: "550 GSM Ring-Spun Terry Hospitality Towel",
      slug: "550-gsm-ring-spun-terry-hospitality-towel",
      categoryId: "cat-home-accessories-terry-hospitality-towels-bath-towels-500-600-gsm",
      brandId: "brand-rexyl-hospitality",
      description: "Double-stitched hem commercial terry towel engineered for hotel, gym and institutional programmes with high-temperature launderability.",
      technicalSpecs: {
        "Weight": "550 GSM ring-spun cotton terry",
        "Dimensions": "50 × 100 cm / 70 × 140 cm",
        "Certification": "OEKO-TEX Standard 100",
      },
      attributes: {
        colors: ["White", "Navy", "Charcoal", "Sand"],
        size: ["50x100", "70x140"],
        user: ["Unisex"],
        certified_materials: ["OEKO-TEX Standard 100"],
      },
      status: "PUBLISHED",
      isVisible: true,
      stockStatus: "IN_STOCK",
      stockQuantity: 2300,
      images: [
        {
          id: "img-twl-1",
          imageUrl: "/images/cat-terry-towels.webp",
          imageAlt: "550 GSM Ring-Spun Terry Hospitality Towel stack",
          imageSourceUrl: null,
          sortOrder: 0,
          isPrimary: true,
          updatedAt: nowIso,
        },
      ],
      variants: [
        { id: "var-twl-wht-70", sku: "RX-HS-550-WHT-70", color: "White", size: "70x140", stockQuantity: 1500, stockStatus: "IN_STOCK", attributes: {} },
        { id: "var-twl-nvy-70", sku: "RX-HS-550-NVY-70", color: "Navy", size: "70x140", stockQuantity: 450, stockStatus: "IN_STOCK", attributes: {} },
        { id: "var-twl-chr-50", sku: "RX-HS-550-CHR-50", color: "Charcoal", size: "50x100", stockQuantity: 350, stockStatus: "IN_STOCK", attributes: {} },
      ],
      createdBy: null,
      updatedBy: null,
      deletedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: "prod-fairtrade-apron-008",
      sku: "RX-ET-280",
      name: "Fair-Trade Heavy Canvas Utility Apron",
      slug: "fair-trade-heavy-canvas-utility-apron",
      categoryId: "cat-home-accessories-apparel-accessories-canvas-aprons-bags",
      brandId: "brand-rexyl-ecotrace",
      description: "280 GSM traceable Fair-Trade organic cotton canvas barista and workshop apron with brass grommets and reinforced pocket bar-tacks.",
      technicalSpecs: {
        "Fabric weight": "280 GSM organic cotton duck canvas",
        "Composition": "100% Fair-Trade aligned organic cotton",
        "Straps": "Adjustable woven cotton webbing",
      },
      attributes: {
        colors: ["Charcoal", "Navy", "Forest Green", "Sand"],
        size: ["One Size"],
        user: ["Unisex"],
        certified_materials: ["Fair-Trade Aligned", "GOTS Organic Cotton"],
      },
      status: "PUBLISHED",
      isVisible: true,
      stockStatus: "IN_STOCK",
      stockQuantity: 490,
      images: [
        {
          id: "img-apr-1",
          imageUrl: "/images/cat-fair-trade.webp",
          imageAlt: "Fair-Trade Heavy Canvas Utility Apron textile",
          imageSourceUrl: null,
          sortOrder: 0,
          isPrimary: true,
          updatedAt: nowIso,
        },
      ],
      variants: [
        { id: "var-apr-chr", sku: "RX-ET-280-CHR-OS", color: "Charcoal", size: "One Size", stockQuantity: 200, stockStatus: "IN_STOCK", attributes: {} },
        { id: "var-apr-nvy", sku: "RX-ET-280-NVY-OS", color: "Navy", size: "One Size", stockQuantity: 150, stockStatus: "IN_STOCK", attributes: {} },
        { id: "var-apr-fgn", sku: "RX-ET-280-FGN-OS", color: "Forest Green", size: "One Size", stockQuantity: 140, stockStatus: "IN_STOCK", attributes: {} },
      ],
      createdBy: null,
      updatedBy: null,
      deletedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: "prod-knit-hood-005",
      sku: "RX-KN-510",
      name: "Heavy Brushed Fleece Full-Zip Hoodie",
      slug: "heavy-brushed-fleece-full-zip-hoodie",
      categoryId: "cat-knits-sweatshirts-hoodies-full-zip-hoodie",
      brandId: "brand-rexyl-core",
      description: "340 GSM ring-spun cotton/recycled polyester brushed fleece zip hoodie tailored for European retail and profile buyers.",
      technicalSpecs: {
        "Fabric weight": "340 GSM 3-end brushed fleece",
        "Composition": "80% organic cotton / 20% recycled polyester",
        "Zipper": "YKK metal #5 antique brass",
      },
      attributes: {
        colors: ["Charcoal", "Black", "Forest Green"],
        size: ["S", "M", "L", "XL", "XXL"],
        user: ["Unisex"],
        certified_materials: ["GOTS Organic Cotton", "GRS Recycled Polyester"],
      },
      status: "DRAFT",
      isVisible: false,
      stockStatus: "MADE_TO_ORDER",
      stockQuantity: 0,
      images: [
        {
          id: "img-swt-1",
          imageUrl: "/images/cat-sweaters.webp",
          imageAlt: "Heavy Brushed Fleece Full-Zip Hoodie studio shot",
          imageSourceUrl: null,
          sortOrder: 0,
          isPrimary: true,
          updatedAt: nowIso,
        },
      ],
      variants: [
        { id: "var-swt-chr-m", sku: "RX-KN-510-CHR-M", color: "Charcoal", size: "M", stockQuantity: 0, stockStatus: "MADE_TO_ORDER", attributes: {} },
      ],
      createdBy: null,
      updatedBy: null,
      deletedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];
}

export function buildSeedCategoryRequests(nowIso: string): CatalogueCategoryRequest[] {
  return [
    {
      id: "req-cat-flame-001",
      requestType: "NEW_CATEGORY",
      targetCategoryId: null,
      requestedName: "Thermal Insulated Bib Overalls",
      parentCategoryId: "cat-workwear-craftsmen-utility",
      description: "Sub-zero insulated industrial bib overalls for Nordic cold-chain and outdoor utility buyers.",
      suggestedImageUrl: "/images/cat-workwear.webp",
      businessJustification: "Three Nordic utility tenders this quarter require a dedicated thermal bib overall product type under Workwear → Craftsmen & Utility.",
      status: "PENDING",
      requestedBy: "seed-admin",
      requestedByName: "Desk Admin",
      reviewedBy: null,
      reviewedByName: null,
      reviewComment: null,
      createdCategoryId: null,
      createdAt: nowIso,
      reviewedAt: null,
    },
    {
      id: "req-cat-img-002",
      requestType: "CATEGORY_IMAGE_CHANGE",
      targetCategoryId: "cat-denim",
      requestedName: "Denim & Utility",
      parentCategoryId: null,
      description: "Update primary division visual for Denim & Utility with new low-water ozone wash studio photography.",
      suggestedImageUrl: "/images/cat-denim.webp",
      businessJustification: "Align the Denim & Utility header visual with our autumn buyer presentation.",
      status: "PENDING",
      requestedBy: "seed-admin",
      requestedByName: "Desk Admin",
      reviewedBy: null,
      reviewedByName: null,
      reviewComment: null,
      createdCategoryId: null,
      createdAt: nowIso,
      reviewedAt: null,
    },
  ];
}
