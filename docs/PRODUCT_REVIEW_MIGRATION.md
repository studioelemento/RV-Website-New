# Product review migration

The public WooCommerce Store API returned 78 unique published review IDs. Review totals matched its response headers and each ID matched the original product review widget, including its public “show more” pages. The standard WordPress public comments endpoint returned no product review records. The WooCommerce API and product widget provided the reconciliation.

| Original product | Identified | Imported | Skipped on first run | Skipped on rerun | Average |
| --- | ---: | ---: | ---: | ---: | ---: |
| [Greenbae Nutri Mix](https://rvbrothers.in/greenbae-ayurvedic-health-mix/) | 18 | 18 | 0 | 18 | 4.94 |
| [Greenbae Veggie Vitals](https://rvbrothers.in/greenbae-antioxidant-rich-herbal-drink/) | 11 | 11 | 0 | 11 | 5.00 |
| [MICAE Ginger Can](https://rvbrothers.in/natural-ginger-candy/) | 47 | 47 | 0 | 47 | 4.96 |
| [Hairoca Hair Oil](https://rvbrothers.in/hairoca-ayurvedic-hair-oil-hair-fall-control/) | 2 | 2 | 0 | 2 | 5.00 |
| **Total** | **78** | **78** | **0** | **78** | |

The import preserved the public display name, rating, original review text as plain text, original UTC timestamp, product association, publication state and WooCommerce review ID. The database verification compared each imported record with the manifest. Legacy published reviews were recorded as Approved, with an import timestamp and moderation history. The rerun added zero reviews and updated zero review records.

Public review record counts are complete. The public API did not supply review titles, reviewer email addresses, attached review photographs or administrative replies. The public widget was configured to omit photos and replies. Reviewer avatars were excluded. Optional fields unavailable for verification were left empty. Unpublished records are outside the public reconciliation.

To reconcile optional metadata or unpublished reviews later, obtain an authorized WooCommerce or WordPress export for product IDs 131, 4125, 130 and 132. Include review IDs, product IDs, original timestamps, states, title metadata, attachment IDs and files, and parent-child comment links for replies. Transfer any private contact fields securely and retain only the information needed for administration.
