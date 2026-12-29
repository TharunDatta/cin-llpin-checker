# Identifier research and validation decisions

## Sources

- [MCA Corporate Data Management metadata](https://www.mcacdm.nic.in/docs/metadata.pdf), entries for CIN, company class and industrial classification.
- [MCA quarterly bulletin, April–June 2024, table 13 (state abbreviations)](https://www.mca.gov.in/bin/dms/getdocument?mds=ufb472J7Xw4%252BNuStNOdCTQ%253D%253D&type=open).
- [Annual Survey of Industries manual, 2022–23, section 3.3.3](https://des.delhi.gov.in/sites/default/files/DES/generic_multiple_files/asi_manual_2022-23.pdf), ownership codes and structure.
- [FIU-IND FINGate 2.0 reporting manual, pp. 70, 88–89](https://www.fiuindia.gov.in/pdfs/quicklinks/User_Manual_Reports_FINGate_Portal.pdf), company-type codes and format validation.
- [MCA registered companies up to 1980](https://www.mca.gov.in/Ministry/pdf/llpreg_1980.pdf), historic CIN examples, including a company incorporated in 1857 and a Pune (PN) CIN.
- [CIN code guide by CS Pratik K Shah](https://learn.cspratik.com/docs/other-resources/state-codes-cin-format/), additional observed state and type codes.
- [CIN state/type format guide](https://ofinlegal.com/tools-calculators/cin-llpin-lookup/), supplemental aliases.
- [MCA LLP Form 4 instructions](https://www.mca.gov.in/content/dam/mca/mca-forms-instruction-kit/Form-No.-4_help%20kit_clean%20copy.pdf), official LLP record lookup approach.
- [LLPIN format guide](https://www.indiafilings.com/llp-registration/registration-number), three letters, hyphen, four digits.
- [FileSure public company search and sample CIN](https://www.filesure.in/).
- [MCA / PIB announcement of the February 2026 ROC reorganization](https://www.mca.gov.in/bin/dms/getdocument?mds=pfP4Gkc7e%252FOB0p6rQQBfwQ%253D%253D&type=open); [October 2026 company registration data with observed ROC-code mappings](https://dev.to/daemondata/how-many-companies-were-registered-in-india-in-october-2026-17622-new-companies-by-state-type-2h9b).
- Observed registrations: [TZ / Coimbatore, U02006TZ2016PTC027748](https://www.thecompanycheck.com/company/1-chandanapremi-aroma-private-limited/U02006TZ2016PTC027748), [LH / Ladakh, U40100LH2021PTC011284](https://www.companyseekers.com/company/silk-route-energy-private-limited/U40100LH2021PTC011284).
- [MCA state abbreviation table including UK](https://www.mca.gov.in/bin/dms/getdocument?mds=bET%252F2TaeKGL%252BcFb%252FaHrrXg%253D%253D&type=open).
- [MCA INC-6 instruction kit: conversion of a private company into an OPC](https://www.mca.gov.in/content/dam/mca-aem-forms/instructionkits/Instruction%20Kit_INC-6.pdf), and [observed conversion of a 2012 CIN to OPC](https://www.thecompanycheck.com/company/technovative-digital-private-limited-opc/U72300MH2012OPC235010).
- [ICSI supplement, Rule 2A on companies not considered listed](https://www.icsi.edu/media/webmodules/Supplement_ACLP.pdf).
- [MCA list of LLPs registered in 2009, starting at AAA-0001](https://www.mca.gov.in/Ministry/pdf/List%20of%20LLPs-2009.pdf).
- [MCA explanation of eight-digit DINs](https://mca.gov.in/content/dam/mca/pdf/mca-services/company-e-filing/incorporation-change-services/Incorporating%20a%20Public%20Limited%20Company%20in%20India.pdf).

## CIN positions

| Positions | Required pattern | Interpretation |
|---|---|---|
| 1 | L or U | Listed / unlisted as encoded |
| 2–6 | Five digits | NIC industry code (numeric format only) |
| 7–8 | Known two-letter code | State/UT or historic registration jurisdiction |
| 9–12 | Four digits | Incorporation year |
| 13–15 | Known three-letter code | Company type / ownership code |
| 16–21 | Six digits | ROC registration number |

A CIN is 21 characters. No checksum or authoritative existence lookup is implemented.

State aliases are deliberately explicit: TS/TG Telangana, OD/OR Odisha, CG/CT Chhattisgarh, DH/DN Dadra and Nagar Haveli, UK/UT/UR Uttarakhand, PN/MH Maharashtra. State names reflect the registration code, not a guaranteed present-day office address. TZ maps to Tamil Nadu (Coimbatore), LH to Ladakh, DC to Delhi, UW to Uttar Pradesh, MR and ME to Maharashtra, and WR to West Bengal. The latter five reflect the 2026 ROC reorganization. UK is supported because MCA itself lists it as the abbreviation for Uttarakhand; it is not evidence that every UK-formatted CIN was issued. Companies in Ladakh can also bear JK CINs, so a JK result carries a geographic caveat. The code map is not limited by incorporation year because registration jurisdiction and ownership can change.

Company-type codes are taken from the cited references and kept in one map. FLC has conflicting interpretations: the ASI manual treats it as a public limited foreign company, while the FIU manual describes a public limited financial lease company. The checker reports the shared public limited classification and displays a caveat rather than claiming certainty.

The incorporation year must be between 1850 and the current calendar year (a deliberately broad plausibility rule, not a published MCA hard lower bound). The MCA historical list confirms pre-1900 companies, so a conventional 1900 lower cutoff would wrongly reject real identifiers.

## LLPIN

The canonical displayed format is three ASCII letters, a literal hyphen, and four digits. Its length is eight characters including the hyphen. Lowercase letters and outer whitespace are normalized, along with common invisible copy-paste marks. A missing hyphen gives an explicit repair suggestion instead of silently changing the input. The FIU manual describes a seven-character alphanumeric value when the separator is excluded.

The identifier itself cannot reveal incorporation year or state. LLPs do not have a company listing status; those fields are marked Not encoded / Not applicable in the UI.

## Scope and limits

- This is offline structural and code-map validation, not an official verification service.
- Unknown state/type codes are diagnosed against the documented map; an unfamiliar historical code may require a registry lookup.
- The five-digit industry and six-digit registration parts are checked for character format, not verified against a live MCA/NIC database. All-zero CIN and LLPIN registration serials are rejected as a local plausibility rule (the historical MCA LLP list starts at AAA-0001); this is not a published exhaustive MCA allocation specification. Leading zeros in nonzero serials are preserved.
- An L + OPC combination is rejected as inconsistent with an OPC's private-company classification and current listed-company rules. No blanket rule rejects all listed private-company codes or historical debt issuers. OPCs incorporated before 2014 remain valid because conversions preserve the original incorporation year; a note explains this.
- The checker accepts one identifier per line and retains original line numbers. Duplicate normalized inputs are flagged against their first occurrence; row counts and unique input counts are separate. Outer whitespace, ASCII lowercase case and common invisible copy-paste marks (U+200B–U+200D, U+2060, U+FEFF) are normalized; other internal whitespace, punctuation and Unicode look-alikes are not silently corrected. Raw input is preserved in exports.
- PAN, GSTIN, FCRN and DIN-shaped values get a specific unsupported-identifier message rather than a guessed CIN/LLPIN type. Shape recognition is not tax or MCA identity validation; an eight-digit number could be something other than a DIN.
- CSV imports support a single-column list or a file with exactly one recognized identifier header (CIN, LLPIN, Identifier, etc.). Text lists remain one entry per line. Ambiguous multi-column CSV files are rejected rather than silently dropping data. CSV files have an independent 20 MiB source-file cap for browser memory protection; only the extracted identifier column counts toward the checker limits. Rows are processed individually and unrelated field values are discarded. Import never uploads a file.
- A batch can contain up to 10,000 nonblank entries and 1,000,000 characters. Over-limit input is rejected explicitly rather than truncated.
- Recognition and validation are separate: for CIN diagnostics only, spaces and common hyphen/underscore separators may be removed from a candidate copy to identify its likely structure. They stay in the submitted identifier and are not accepted as CIN characters. A plausible CIN takes priority over an LLP guess; a CIN-shaped prefix alone is not enough to classify arbitrary suffixes. The checker requires full structural evidence or a plausible truncated identifier, and checks for forbidden characters before positional decoding even if the raw input has 21 characters. LLP recognition requires a letter-bearing series and evidence of a single serial rather than any hyphenated string.
