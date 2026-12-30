// The company description and the opened-laptop example are from the supplied brief.
// All other clauses are fictional test fixtures, never seeded into MongoDB.
const data = [
  [
    'Company overview',
    'Company',
    [
      [
        'About ShopSmart',
        'ShopSmart is a global e-commerce marketplace that serves millions of customers. It sells electronics, fashion, home appliances, books, healthcare products and groceries.',
      ],
      [
        'ShopSmart AI services',
        'ShopSmart AI is a shopping assistant that helps customers discover products, compare options, track shipments and find answers in company policies.',
      ],
      [
        'Operations',
        'ShopSmart manages inventory across multiple warehouses. Its operations teams coordinate order fulfillment, customer support, logistics, promotions and pricing.',
      ],
    ],
  ],
  [
    'Laptop return policy',
    'Returns',
    [
      ['Opened products', 'You can return an opened laptop within 7 days if it has no physical damage.'],
      [
        'Starting a return',
        'To start a laptop return, open My Orders, select the laptop and choose Request return. Include the original charger and accessories when you pack it.',
      ],
    ],
  ],
  [
    'Refund policy',
    'Refunds',
    [
      [
        'Refund timeline',
        'After your return passes inspection, ShopSmart issues the refund to your original payment method within 5–7 business days. Your bank may take additional time to post the credit.',
      ],
      [
        'Tracking a refund',
        'To check your refund status, open My Orders, choose the returned item and select Refund details.',
      ],
    ],
  ],
  [
    'Shipping and delivery',
    'Shipping',
    [
      [
        'Standard delivery',
        'Standard delivery takes 3–5 business days after dispatch. You can check the estimated delivery date and delivery fee at checkout before placing the order.',
      ],
      [
        'Tracking an order',
        'To track a shipment, open My Orders, select the order and choose Track package. Tracking appears after the carrier scans the package.',
      ],
      [
        'Late deliveries',
        'If your package is late, select Delivery help in My Orders after the estimated delivery date has passed.',
      ],
    ],
  ],
  [
    'Membership benefits',
    'Membership',
    [
      [
        'Prime delivery',
        'Prime membership includes free standard delivery on eligible items marked with the Prime badge. Express shipping and oversized items may have extra charges.',
      ],
      [
        'Basic and Premium',
        'ShopSmart offers Basic, Prime and Premium memberships. Basic members pay the delivery fee shown at checkout. Premium members receive Prime benefits and priority customer support.',
      ],
    ],
  ],
  [
    'Order cancellations',
    'Orders',
    [
      [
        'After shipment',
        'You cannot cancel an order after it has shipped. Once it arrives, check the product’s return policy to see whether you can send it back.',
      ],
      [
        'Before shipment',
        'Before shipment, go to My Orders, select the order and choose Cancel order. The option is available until dispatch.',
      ],
    ],
  ],
  [
    'Smartphone warranty',
    'Warranty',
    [
      [
        'Warranty period',
        'Smartphones covered by this policy have a 12-month manufacturer warranty from the date of delivery for manufacturing defects. Accidental damage and liquid damage are excluded.',
      ],
      [
        'Making a claim',
        'For a smartphone warranty claim, keep your invoice and contact the manufacturer’s authorized service center with the device serial number.',
      ],
    ],
  ],
  [
    'Seller guidelines',
    'Sellers',
    [
      [
        'Product listings',
        'Sellers must provide accurate product descriptions, prices, stock levels and photographs. Each listing must identify the seller and disclose warranty terms.',
      ],
      [
        'Dispatch deadlines',
        'Sellers must dispatch confirmed orders within 2 business days and provide a tracking number.',
      ],
    ],
  ],
]
export const samples = data.map(([title, category, sections], i) => ({
  id: 'demo-' + i,
  title,
  category,
  version: '2026.1',
  region: 'Global',
  effective: '2026-01-01',
  status: 'approved',
  demo: true,
  filename: 'Sample policy',
  origin:
    i === 0
      ? 'Based on the ShopSmart hackathon scenario.'
      : i === 1
        ? 'The 7-day example comes from the brief. The return steps are fictional.'
        : 'Fictional policy for demonstration only.',
  chunks: sections.map(([section, text], index) => ({ index, section, text })),
}))
