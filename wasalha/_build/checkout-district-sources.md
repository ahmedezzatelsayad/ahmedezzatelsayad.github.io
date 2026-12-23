# District suggestions

Static locality names are a convenience, not address verification, a complete district register, a carrier-acceptance check, or a reason to reject an address. Imports are limited to the 150 existing city choices; no cities were added or removed. Match within the existing administrative region. Prefer the National Address snapshot when a city match has district names; otherwise use unambiguous city matches in municipal coding. Keep manual entry for sparse/missing districts and new neighborhood names. The order service still requires staff to check the National Address.

Source datasets inspected 2026-12-23. Data provided under CC0 by their maintainer (see each source's `LICENSE-DATA`); only Arabic locality names are distributed here, no geometries or personal information. The current official live lookup at https://api.address.gov.sa/Districts requires an API subscription, so these lists must not be described as coming from a live SPL verification call.

- https://github.com/yasseralsamman/saudi-national-address (`data/source/cities.json` Git blob `63fb90f701f855e4afa30d7f4bbf9b18ebff2055`; `districts.json` `9baa2ba88aa8269577d9d8017847d1fccdfe822d`).
- https://github.com/yasseralsamman/saudi-municipal-coding (`data/source/cities.json` `a0761e5475e7c33f468bca632c90b46b81e0f1ad`; `districts.json` `4bb33500d96e3fbcb3ddb97b9352c59d823cd4c1`).

Regenerate with `python wasalha/_build/checkout_districts.py DIRECTORY`, with the named snapshots under `saudi-national-address-{cities,districts}.json` and `saudi-municipal-coding-{cities,districts}.json`. Without an argument, refresh the 238 already-generated checkout pages without rebuilding unrelated catalog prices or inventory.
