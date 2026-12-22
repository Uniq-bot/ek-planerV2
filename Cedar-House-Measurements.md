# Cedar House measurement schedule

22 December 2026 · EK Planner · Three-storey concept model

The source preview describes dimensions estimated from one photograph. This audit checks the model against its geometry and the editor. It does not establish site dimensions, structural capacity, safe egress or building-code compliance.

## Files and changes

- [Checked drawing](Cedar-House-Checked.ekplan.json) extends the first-floor bathroom partition by 500 mm to meet the south bedroom wall. The adjoining room outlines and existing bedroom door support this interpretation. All other object records match the [original](Cedar-House.ekplan.json).
- [Curve study](Cedar-House-Curve-Study.ekplan.json) adds a 420 mm outward bow on the upper south elevation, repositions two windows on the arc and extends the en suite partition to meet it. The original has no curved walls.

In 2D, sign in and use **File → Import Project JSON**. Select **Areas → All floors** to review the building totals. Both copies have wall dimensions and room names enabled.

## Measurement basis

Wall lengths follow the centerline and include door and window spans. Enclosed areas follow the inside wall faces. Remaining area deducts the footprints of internal partition strips outside the boundary calculation and the floor openings. It includes space occupied by furniture, fixtures, columns and the stair base. Neither area is a certified usable-area figure. Curved faces are sampled for the polygon calculation. Totals use unrounded values.

### Cedar House · Checked

| Level | Elevation mm | Walls m | Inside faces m² | Deductions m² | Remaining m² |
|---|---|---|---|---|---|
| Ground · Living & dining | 450 | 48.75 | 69.1126 | 0.8738 | 68.2388 |
| First · Bedrooms & balcony | 3850 | 58.77 | 77.7516 | 7.6815 | 70.0702 |
| Second · Suite & studio | 7250 | 47.75 | 61.1325 | 7.6815 | 53.4511 |
| Building | — | 155.27 | 207.9968 | 16.2367 | 191.7601 |

| Level | Enclosed space | Inside faces m² |
|---|---|---|
| garden | Stair hall / Kitchen / Dining / Lounge | 64.2402 |
| garden | Shower room | 4.8724 |
| balcony | Family room | 31.7497 |
| balcony | West bedroom | 27.9502 |
| balcony | South bedroom | 11.1742 |
| balcony | Bath | 6.8776 |
| suite | Main bedroom | 17.0592 |
| suite | Studio | 33.6427 |
| suite | En suite | 10.4307 |

### Cedar House · Curved wall study

| Level | Elevation mm | Walls m | Inside faces m² | Deductions m² | Remaining m² |
|---|---|---|---|---|---|
| Ground · Living & dining | 450 | 48.75 | 69.1126 | 0.8738 | 68.2388 |
| First · Bedrooms & balcony | 3850 | 58.77 | 77.7516 | 7.6815 | 70.0702 |
| Second · Suite & studio | 7250 | 48.2223 | 63.4425 | 7.6815 | 55.7610 |
| Building | — | 155.7423 | 210.3067 | 16.2367 | 194.0700 |

| Level | Enclosed space | Inside faces m² |
|---|---|---|
| garden | Stair hall / Kitchen / Dining / Lounge | 64.2402 |
| garden | Shower room | 4.8724 |
| balcony | Family room | 31.7497 |
| balcony | West bedroom | 27.9502 |
| balcony | South bedroom | 11.1742 |
| balcony | Bath | 6.8776 |
| suite | Main bedroom | 17.0592 |
| suite | Studio | 34.9554 |
| suite | En suite | 11.4279 |

## Vertical connections

| Level | Elevation mm | Level height mm | Slab mm | Ceiling height mm | Ceiling thickness mm |
|---|---|---|---|---|---|
| Ground · Living & dining | 450 | 3400 | 450 | 3180 | 120 |
| First · Bedrooms & balcony | 3850 | 3400 | 220 | 3180 | 120 |
| Second · Suite & studio | 7250 | 3180 | 220 | 3180 | 120 |

Both U-shaped flights rise 3,400 mm and have 18 modeled steps. Their plan size is 3,380 × 2,140 mm. Each upper slab has a 3,440 × 2,200 mm opening with a 2,310 × 140 mm notch, giving a cut area of 7.2446 m². Both shaft centers are at (−275, −2,050) mm.

## Checked drawing objects

All dimensions below are stored model values in millimeters except rotations in degrees. X and Y locate each object. Width is wall length for straight walls and opening span for doors and windows. Room boxes are extents of the draft outline. The enclosed-area tables above account for the actual wall faces. The elevation field uses the project’s native object conventions, including absolute elevations for generated floor cuts.

### Ground · Living & dining

| Object | Name | Type | X | Y | Width | Depth | Height | Elevation | Rotation |
|---|---|---|---|---|---|---|---|---|---|
| garden-wall-1 | West elevation | wall | -5300 | -1275 | 5250 | 210 | 3180 | 0 | -90 |
| garden-wall-2 | Garden elevation | wall | 0 | -3900 | 10600 | 210 | 3180 | 0 | 0 |
| garden-wall-3 | East elevation | wall | 5300 | 0 | 7800 | 210 | 3180 | 0 | 90 |
| garden-wall-4 | South elevation | wall | 1800 | 3900 | 7000 | 210 | 3180 | 0 | 180 |
| garden-wall-5 | Return | wall | -1700 | 2625 | 2550 | 210 | 3180 | 0 | -90 |
| garden-wall-6 | Bay | wall | -3500 | 1350 | 3600 | 210 | 3180 | 0 | 180 |
| garden-door-7 | Main entrance | door | -5300 | 510 | 1100 | 210 | 2250 | 0 | -90 |
| garden-window-8 | Graphite twin casement | window | -5300 | -1760 | 1720 | 210 | 1470 | 650 | -90 |
| garden-door-9 | Kitchen entrance | door | -1700 | 2470 | 1040 | 210 | 2250 | 0 | -90 |
| garden-window-10 | Graphite twin casement | window | 220 | 3900 | 1980 | 210 | 800 | 1420 | 180 |
| garden-window-11 | Graphite picture window | window | 3940 | 3900 | 710 | 210 | 1550 | 660 | 180 |
| garden-window-12 | Graphite twin casement | window | -3320 | -3900 | 2260 | 210 | 1660 | 710 | 0 |
| garden-window-13 | Graphite twin casement | window | 3030 | -3900 | 2280 | 210 | 1660 | 710 | 0 |
| garden-window-14 | Graphite twin casement | window | 5300 | -1170 | 1910 | 210 | 1660 | 710 | 90 |
| garden-wall-15 | Shower room | wall | 2900 | 2725 | 2350 | 125 | 3180 | 0 | -90 |
| garden-wall-16 | Shower room entrance | wall | 4100 | 1550 | 2400 | 125 | 3180 | 0 | 0 |
| garden-door-17 | Shower room door | door | 3540 | 1550 | 860 | 125 | 2250 | 0 | 0 |
| garden-room-18 | Lounge | room | -3375 | -1275 | 3850 | 5250 | 3180 | 0 | 0 |
| garden-room-19 | Kitchen | room | 600 | 2360 | 4600 | 3080 | 3180 | 0 | 0 |
| garden-room-20 | Shower room | room | 4100 | 2725 | 2400 | 2350 | 3180 | 0 | 0 |
| garden-room-21 | Dining | room | 3100 | -1175 | 4400 | 5450 | 3180 | 0 | 0 |
| garden-room-22 | Stair hall | room | -275 | -1540 | 2350 | 4720 | 3180 | 0 | 0 |
| garden-wall-23 | Stair spine | wall | -1450 | -2100 | 3600 | 125 | 3400 | 0 | -90 |
| garden-wall-24 | Gallery spine | wall | 900 | -2100 | 3600 | 125 | 3400 | 0 | -90 |
| garden-stairs-25 | Return stair · oak and glass | stairs | -275 | -2050 | 3380 | 2140 | 3400 | 0 | -90 |
| garden-light-27 | Warm downlight | light | -290 | 260 | 135 | 135 | 22 | 3180 | 0 |
| PEiacMfiCf | Raised entrance court | terrace | -4277.5 | 3517.5 | 4945 | 4125 | 445 | -5 | 0 |
| sp1822cUv- | West walk | terrace | -6077.5 | -1432.5 | 1345 | 5775 | 445 | -5 | 0 |
| O7_gep-3g6 | Front walk | terrace | 2917.5 | 4792.5 | 9445 | 1575 | 445 | -5 | 0 |
| u3hWqnzHhB | Side court | terrace | 6522.5 | -157.5 | 2235 | 8325 | 445 | -5 | 0 |
| iiybnFawtp | Garden walk | terrace | 0 | -4162.5 | 10810 | 315 | 445 | -5 | 0 |
| VjuQwM0Hu4 | Entrance tread 1 | terrace | -6920 | 2530 | 340 | 2020 | 300 | -150 | 0 |
| QJDFsDgXNs | Entrance tread 2 | terrace | -7260 | 2530 | 340 | 2020 | 150 | -300 | 0 |
| garden-column-28 | Black steel pilotis | column | -5320 | 3940 | 136 | 136 | 2910 | 0 | 0 |
| garden-column-29 | Black steel pilotis | column | 7220 | 4110 | 136 | 136 | 3220 | 0 | 0 |
| garden-column-30 | Black steel pilotis | column | 7220 | -2590 | 136 | 136 | 3220 | 0 | 0 |
| garden-beam-31 | Porch fascia | beam | -4167.5 | 4360 | 4725 | 100 | 590 | 2890 | 0 |
| garden-beam-32 | West fascia | beam | -6475 | -10 | 110 | 8640 | 590 | 2890 | 0 |
| garden-beam-33 | Garden fascia | beam | -5860 | -4167.5 | 1120 | 325 | 590 | 2890 | 0 |
| garden-column-34 | Honey cedar · fluted lining | column | -5912.5 | 152.5 | 1015 | 8315 | 45 | 2900 | 0 |
| garden-beam-35 | Porch canopy | beam | -5912.5 | 152.5 | 1015 | 8315 | 535 | 2945 | 0 |
| garden-column-36 | Honey cedar · fluted lining | column | -3605 | 2882.5 | 3600 | 2855 | 45 | 2900 | 0 |
| garden-beam-37 | Porch canopy | beam | -3605 | 2882.5 | 3600 | 2855 | 235 | 2945 | 0 |
| garden-light-38 | Warm downlight | light | -5950 | 2060 | 135 | 135 | 22 | 2898 | 0 |
| garden-light-39 | Warm downlight | light | -5950 | -1840 | 135 | 135 | 22 | 2898 | 0 |
| garden-light-40 | Warm downlight | light | -3590 | 2750 | 135 | 135 | 22 | 2898 | 0 |
| garden-beam-41 | South sill course | beam | 70 | 4045 | 10960 | 80 | 170 | 3180 | 0 |
| garden-beam-42 | Side sill course | beam | 5477.5 | 3947.5 | 145 | 115 | 170 | 3180 | 0 |
| garden-decor-43 | Stonewashed area rug | decor | -3430 | -1880 | 2980 | 2650 | 18 | 0 | 0 |
| garden-sofa-44 | Cream linen sofa | sofa | -4655 | -1860 | 2630 | 880 | 930 | 60 | 270 |
| garden-table-45 | Round woven coffee table | table | -3290 | -1820 | 960 | 960 | 453 | 60 | 0 |
| garden-chair-46 | Ivory barrel chair | chair | -2690 | -2920 | 760 | 710 | 850 | 60 | 35 |
| garden-lamp-47 | Linen tripod floor lamp | lamp | -4840 | -3490 | 440 | 440 | 1550 | 0 | 0 |
| garden-beam-48 | Floating oak media console | beam | -1730 | -1800 | 340 | 2180 | 320 | 190 | 0 |
| garden-beam-49 | Graphite display | beam | -1600 | -1800 | 60 | 1635 | 915.6 | 795 | 0 |
| garden-decor-50 | Potted Pothos | decor | -1940 | -3490 | 500 | 510 | 655 | 0 | 0 |
| garden-decor-51 | Framed color-block artwork | decor | -3350 | 1190 | 1730 | 55 | 1030 | 1150 | 0 |
| garden-light-52 | Lounge pendant | light | -3450 | -1720 | 135 | 135 | 22 | 3180 | 0 |
| garden-kitchen-53 | French-Door Refrigerator | kitchen | -980 | 3400 | 890 | 740 | 1820 | 0 | 0 |
| garden-kitchen-54 | Farmhouse Sink Cabinet | kitchen | 220 | 3454 | 1010 | 650 | 1140 | 0 | 0 |
| garden-kitchen-55 | Induction Range | kitchen | 1940 | 3446 | 600 | 660 | 910 | 0 | 0 |
| garden-kitchen-56 | Oak base & quartz worktop | kitchen | -410 | 3470 | 240 | 627 | 920 | 0 | 0 |
| garden-kitchen-57 | Oak base & quartz worktop | kitchen | 1182.5 | 3470 | 905 | 627 | 920 | 0 | 0 |
| garden-kitchen-58 | Oak base & quartz worktop | kitchen | 2535 | 3470 | 580 | 627 | 920 | 0 | 0 |
| garden-decor-59 | Countertop Stand Mixer | decor | 1120 | 3460 | 260 | 400 | 370 | 920 | 0 |
| garden-kitchen-60 | Quartz Kitchen Island | kitchen | 960 | 1650 | 1770 | 830 | 920 | 0 | 180 |
| garden-light-61 | Island pendant | light | 950 | 1650 | 135 | 135 | 22 | 3180 | 0 |
| garden-decor-62 | Frameless Corner Shower | decor | 4690 | 3275 | 950 | 950 | 2010 | 0 | 0 |
| garden-decor-63 | Close-Coupled Toilet | decor | 3490 | 3428 | 400 | 670 | 810 | 0 | 0 |
| garden-decor-64 | Floating Oak Vanity | decor | 4640 | 1850 | 900 | 460 | 520 | 440 | 180 |
| garden-beam-65 | Vanity mirror | beam | 4640 | 1646 | 810 | 40 | 890 | 1080 | 0 |
| garden-light-66 | Warm downlight | light | 3990 | 2620 | 135 | 135 | 22 | 3180 | 0 |
| garden-table-67 | Dining Table | table | 3100 | -1510 | 1900 | 940 | 760 | 0 | 0 |
| garden-chair-68 | Oak and cane lounge chair | chair | 2460 | -730 | 490 | 510 | 850 | 0 | 180 |
| garden-chair-69 | Oak and cane lounge chair | chair | 2460 | -2290 | 490 | 510 | 850 | 0 | 0 |
| garden-chair-70 | Oak and cane lounge chair | chair | 3100 | -730 | 490 | 510 | 850 | 0 | 180 |
| garden-chair-71 | Oak and cane lounge chair | chair | 3100 | -2290 | 490 | 510 | 850 | 0 | 0 |
| garden-chair-72 | Oak and cane lounge chair | chair | 3740 | -730 | 490 | 510 | 850 | 0 | 180 |
| garden-chair-73 | Oak and cane lounge chair | chair | 3740 | -2290 | 490 | 510 | 850 | 0 | 0 |
| garden-wardrobe-74 | Walnut library wall | wardrobe | 1190 | -1960 | 2240 | 374 | 2120 | 0 | 90 |
| garden-decor-75 | Potted Pothos | decor | 4780 | -3400 | 580 | 620 | 830 | 0 | 0 |
| garden-light-76 | Dining pendant | light | 3100 | -1510 | 135 | 135 | 22 | 3180 | 0 |

| Opening | Host wall | Offset from center mm | Sill mm | Head mm |
|---|---|---|---|---|
| garden-door-7 | garden-wall-1 | -1785 | 0 | 2250 |
| garden-window-8 | garden-wall-1 | 485 | 650 | 2120 |
| garden-door-9 | garden-wall-5 | 155 | 0 | 2250 |
| garden-window-10 | garden-wall-4 | 1580 | 1420 | 2220 |
| garden-window-11 | garden-wall-4 | -2140 | 660 | 2210 |
| garden-window-12 | garden-wall-2 | -3320 | 710 | 2370 |
| garden-window-13 | garden-wall-2 | 3030 | 710 | 2370 |
| garden-window-14 | garden-wall-3 | -1170 | 710 | 2370 |
| garden-door-17 | garden-wall-16 | -560 | 0 | 2250 |

### First · Bedrooms & balcony

| Object | Name | Type | X | Y | Width | Depth | Height | Elevation | Rotation |
|---|---|---|---|---|---|---|---|---|---|
| balcony-wall-77 | West elevation | wall | -5300 | 0 | 7800 | 210 | 3180 | 0 | -90 |
| balcony-wall-78 | Garden elevation | wall | 0 | -3900 | 10600 | 210 | 3180 | 0 | 0 |
| balcony-wall-79 | East elevation | wall | 5300 | 205 | 8210 | 210 | 3180 | 0 | 90 |
| balcony-wall-80 | South elevation | wall | 3960 | 4310 | 2680 | 210 | 3180 | 0 | 180 |
| balcony-wall-81 | Return | wall | 2620 | 4105 | 410 | 210 | 3180 | 0 | -90 |
| balcony-wall-82 | Bay | wall | -1340 | 3900 | 7920 | 210 | 3180 | 0 | 180 |
| balcony-window-83 | Graphite twin casement | window | -5300 | 1980 | 1750 | 210 | 1650 | 690 | -90 |
| balcony-window-84 | Graphite twin casement | window | -5300 | -1640 | 1740 | 210 | 1650 | 690 | -90 |
| balcony-window-85 | Graphite twin casement | window | -3290 | 3900 | 2010 | 210 | 1660 | 695 | 180 |
| balcony-window-86 | Graphite twin casement | window | 230 | 3900 | 1980 | 210 | 1660 | 695 | 180 |
| balcony-window-87 | Graphite picture window | window | 3210 | 4310 | 620 | 210 | 1190 | 1110 | 180 |
| balcony-beam-88 | Charcoal ventilation louvre | beam | 3210 | 4448 | 540 | 50 | 40 | 1615 | 0 |
| balcony-beam-89 | Charcoal ventilation louvre | beam | 3210 | 4448 | 540 | 50 | 40 | 1674 | 0 |
| balcony-beam-90 | Charcoal ventilation louvre | beam | 3210 | 4448 | 540 | 50 | 40 | 1733 | 0 |
| balcony-beam-91 | Charcoal ventilation louvre | beam | 3210 | 4448 | 540 | 50 | 40 | 1792 | 0 |
| balcony-beam-92 | Charcoal ventilation louvre | beam | 3210 | 4448 | 540 | 50 | 40 | 1851 | 0 |
| balcony-beam-93 | Charcoal ventilation louvre | beam | 3210 | 4448 | 540 | 50 | 40 | 1910 | 0 |
| balcony-beam-94 | Charcoal ventilation louvre | beam | 3210 | 4448 | 540 | 50 | 40 | 1969 | 0 |
| balcony-beam-95 | Charcoal ventilation louvre | beam | 3210 | 4448 | 540 | 50 | 40 | 2028 | 0 |
| balcony-beam-96 | Charcoal ventilation louvre | beam | 3210 | 4448 | 540 | 50 | 40 | 2087 | 0 |
| balcony-beam-97 | Charcoal ventilation louvre | beam | 3210 | 4448 | 540 | 50 | 40 | 2146 | 0 |
| balcony-beam-98 | Charcoal ventilation louvre | beam | 3210 | 4448 | 540 | 50 | 40 | 2205 | 0 |
| balcony-window-99 | Graphite picture window | window | 4530 | 4310 | 620 | 210 | 1190 | 1110 | 180 |
| balcony-beam-100 | Charcoal ventilation louvre | beam | 4530 | 4448 | 540 | 50 | 40 | 1615 | 0 |
| balcony-beam-101 | Charcoal ventilation louvre | beam | 4530 | 4448 | 540 | 50 | 40 | 1674 | 0 |
| balcony-beam-102 | Charcoal ventilation louvre | beam | 4530 | 4448 | 540 | 50 | 40 | 1733 | 0 |
| balcony-beam-103 | Charcoal ventilation louvre | beam | 4530 | 4448 | 540 | 50 | 40 | 1792 | 0 |
| balcony-beam-104 | Charcoal ventilation louvre | beam | 4530 | 4448 | 540 | 50 | 40 | 1851 | 0 |
| balcony-beam-105 | Charcoal ventilation louvre | beam | 4530 | 4448 | 540 | 50 | 40 | 1910 | 0 |
| balcony-beam-106 | Charcoal ventilation louvre | beam | 4530 | 4448 | 540 | 50 | 40 | 1969 | 0 |
| balcony-beam-107 | Charcoal ventilation louvre | beam | 4530 | 4448 | 540 | 50 | 40 | 2028 | 0 |
| balcony-beam-108 | Charcoal ventilation louvre | beam | 4530 | 4448 | 540 | 50 | 40 | 2087 | 0 |
| balcony-beam-109 | Charcoal ventilation louvre | beam | 4530 | 4448 | 540 | 50 | 40 | 2146 | 0 |
| balcony-beam-110 | Charcoal ventilation louvre | beam | 4530 | 4448 | 540 | 50 | 40 | 2205 | 0 |
| balcony-window-111 | Graphite twin casement | window | -3350 | -3900 | 2020 | 210 | 1660 | 710 | 0 |
| balcony-window-112 | Graphite twin casement | window | 3040 | -3900 | 2370 | 210 | 1660 | 710 | 0 |
| balcony-sliding-door-113 | Balcony slider | sliding-door | 5300 | 10 | 1890 | 210 | 2320 | 0 | 90 |
| balcony-wall-114 | Bedroom partition | wall | -1450 | 2400 | 3000 | 125 | 3180 | 0 | -90 |
| balcony-wall-115 | West bedroom entry | wall | -1450 | 300 | 1200 | 125 | 3180 | 0 | -90 |
| balcony-door-116 | Bedroom 1 door | door | -1450 | 300 | 900 | 125 | 2250 | 0 | -90 |
| balcony-wall-117 | South bedroom entry | wall | 585 | 900 | 4070 | 125 | 3180 | 0 | 0 |
| balcony-door-118 | Bedroom 2 door | door | 1860 | 900 | 900 | 125 | 2250 | 0 | 0 |
| balcony-wall-119 | Bathroom wall | wall | 2620 | 2400 | 3000 | 125 | 3180 | 0 | -90 |
| balcony-wall-120 | Bathroom entry | wall | 3960 | 1400 | 2680 | 125 | 3180 | 0 | 0 |
| balcony-door-121 | Bathroom door | door | 3320 | 1400 | 880 | 125 | 2250 | 0 | 0 |
| balcony-room-122 | West bedroom | room | -3375 | 0 | 3850 | 7800 | 3180 | 0 | 0 |
| balcony-room-123 | South bedroom | room | 585 | 2400 | 4070 | 3000 | 3180 | 0 | 0 |
| balcony-room-124 | Bath | room | 3960 | 2855 | 2680 | 2910 | 3180 | 0 | 0 |
| balcony-room-125 | Family room | room | 1925 | -1250 | 6750 | 5300 | 3180 | 0 | 0 |
| balcony-wall-126 | Stair spine | wall | -1450 | -2100 | 3600 | 125 | 3400 | 0 | -90 |
| balcony-wall-127 | Gallery spine | wall | 900 | -2100 | 3600 | 125 | 3400 | 0 | -90 |
| balcony-stairs-128 | Return stair · oak and glass | stairs | -275 | -2050 | 3380 | 2140 | 3400 | 0 | -90 |
| balcony-light-130 | Warm downlight | light | -290 | 260 | 135 | 135 | 22 | 3180 | 0 |
| 1n3LNkFwM2 | Glass balcony | terrace | 6352.5 | 770 | 1895 | 6860 | 180 | 0 | 0 |
| balcony-beam-131 | Balcony corner post | beam | 6310 | 4180 | 40 | 40 | 1070 | 0 | 0 |
| balcony-beam-132 | Balcony stanchion | beam | 7280 | 4180 | 40 | 40 | 1070 | 0 | 0 |
| balcony-beam-133 | Balcony stanchion | beam | 7280 | 2475 | 40 | 40 | 1070 | 0 | 0 |
| balcony-beam-134 | Balcony stanchion | beam | 7280 | 770 | 40 | 40 | 1070 | 0 | 0 |
| balcony-beam-135 | Balcony stanchion | beam | 7280 | -935 | 40 | 40 | 1070 | 0 | 0 |
| balcony-beam-136 | Balcony stanchion | beam | 7280 | -2640 | 40 | 40 | 1070 | 0 | 0 |
| balcony-beam-137 | Bay sill | beam | 4002.5 | 4250 | 2905 | 490 | 185 | -220 | 0 |
| balcony-beam-138 | Porcelain fascia | beam | 725 | 4897.5 | 14750 | 105 | 600 | 3030 | 0 |
| balcony-beam-139 | Porcelain fascia | beam | 725 | -4687.5 | 14750 | 105 | 600 | 3030 | 0 |
| balcony-beam-140 | Porcelain fascia | beam | -6597.5 | 105 | 105 | 9480 | 600 | 3030 | 0 |
| balcony-beam-141 | Porcelain fascia | beam | 8047.5 | 105 | 105 | 9480 | 600 | 3030 | 0 |
| balcony-column-142 | Honey cedar · fluted lining | column | -5975 | 105 | 1140 | 9480 | 45 | 3042 | 0 |
| balcony-beam-143 | Eaves deck | beam | -5975 | 105 | 1140 | 9480 | 543 | 3087 | 0 |
| balcony-column-144 | Honey cedar · fluted lining | column | 0 | 4425 | 10810 | 840 | 45 | 3042 | 0 |
| balcony-beam-145 | Eaves deck | beam | 0 | 4425 | 10810 | 840 | 543 | 3087 | 0 |
| balcony-column-146 | Honey cedar · fluted lining | column | 6700 | 105 | 2590 | 9480 | 45 | 3042 | 0 |
| balcony-beam-147 | Eaves deck | beam | 6700 | 105 | 2590 | 9480 | 543 | 3087 | 0 |
| balcony-column-148 | Honey cedar · fluted lining | column | 0 | -4320 | 10810 | 630 | 45 | 3042 | 0 |
| balcony-beam-149 | Eaves deck | beam | 0 | -4320 | 10810 | 630 | 543 | 3087 | 0 |
| balcony-light-150 | Warm downlight | light | -6000 | 2050 | 135 | 135 | 22 | 3040 | 0 |
| balcony-light-151 | Warm downlight | light | -6000 | -1750 | 135 | 135 | 22 | 3040 | 0 |
| balcony-light-152 | Warm downlight | light | -3850 | 4480 | 135 | 135 | 22 | 3040 | 0 |
| balcony-light-153 | Warm downlight | light | -790 | 4480 | 135 | 135 | 22 | 3040 | 0 |
| balcony-light-154 | Warm downlight | light | 2200 | 4480 | 135 | 135 | 22 | 3040 | 0 |
| balcony-light-155 | Warm downlight | light | 6200 | 1830 | 135 | 135 | 22 | 3040 | 0 |
| balcony-decor-156 | Stonewashed area rug | decor | -3390 | -2100 | 3020 | 2720 | 18 | 0 | 0 |
| balcony-bed-157 | Slatted oak platform bed | bed | -3390 | -2575 | 1650 | 2110 | 1080 | 60 | 0 |
| balcony-wardrobe-158 | Oak floating-drawer nightstand | wardrobe | -4535 | -3420 | 466 | 425 | 470 | 60 | 180 |
| balcony-wardrobe-159 | Oak floating-drawer nightstand | wardrobe | -2245 | -3420 | 466 | 425 | 470 | 60 | 180 |
| balcony-decor-160 | Pleated linen curtains and blinds | decor | -3370 | -3710 | 2670 | 104 | 2350 | 350 | 180 |
| balcony-lamp-161 | Matte black reading lamp | lamp | -4880 | -530 | 310 | 270 | 1450 | 0 | 0 |
| balcony-light-162 | Warm downlight | light | -3490 | -1310 | 135 | 135 | 22 | 3180 | 0 |
| balcony-wardrobe-163 | Wardrobe with Dressing Desk | wardrobe | -1900 | 2450 | 2180 | 650 | 2280 | 0 | 270 |
| balcony-table-164 | Writing desk | table | -3760 | 3430 | 1580 | 660 | 755 | 0 | 0 |
| balcony-chair-165 | Oak and cane lounge chair | chair | -3760 | 2760 | 490 | 510 | 850 | 0 | 0 |
| balcony-chair-166 | Ember reading chair | chair | -4600 | 1500 | 875 | 805 | 925 | 0 | 215 |
| balcony-lamp-167 | Matte black reading lamp | lamp | -4895 | 790 | 330 | 280 | 1520 | 0 | 0 |
| balcony-light-168 | Warm downlight | light | -3400 | 2060 | 135 | 135 | 22 | 3180 | 0 |
| balcony-decor-169 | Stonewashed area rug | decor | 280 | 2400 | 2690 | 2240 | 18 | 0 | 0 |
| balcony-bed-170 | Slatted oak platform bed | bed | -290 | 2380 | 1480 | 1980 | 1030 | 60 | 270 |
| balcony-wardrobe-171 | Oak floating-drawer nightstand | wardrobe | -1130 | 3410 | 445 | 410 | 455 | 60 | 90 |
| balcony-wardrobe-172 | Oak floating-drawer nightstand | wardrobe | -1130 | 1360 | 445 | 410 | 455 | 60 | 90 |
| balcony-wardrobe-173 | Wardrobe with Dressing Desk | wardrobe | 2200 | 2830 | 1760 | 628 | 2130 | 0 | 270 |
| balcony-decor-174 | Framed color-block artwork | decor | 330 | 1000 | 1360 | 60 | 870 | 1200 | 180 |
| balcony-light-175 | Warm downlight | light | 590 | 2280 | 135 | 135 | 22 | 3180 | 0 |
| balcony-decor-176 | Frameless Corner Shower | decor | 4680 | 3681 | 980 | 990 | 2020 | 0 | 0 |
| balcony-decor-177 | Close-Coupled Toilet | decor | 3360 | 3819 | 400 | 670 | 810 | 0 | 0 |
| balcony-decor-178 | Floating Oak Vanity | decor | 4520 | 1700 | 1040 | 460 | 520 | 440 | 180 |
| balcony-beam-179 | Vanity mirror | beam | 4520 | 1496 | 936 | 40 | 890 | 1080 | 0 |
| balcony-decor-180 | Heated Towel Ladder | decor | 2765 | 2660 | 560 | 125 | 980 | 650 | 90 |
| balcony-light-181 | Warm downlight | light | 3920 | 2690 | 135 | 135 | 22 | 3180 | 0 |
| balcony-decor-182 | Stonewashed area rug | decor | 3050 | -2030 | 3160 | 2330 | 18 | 0 | 0 |
| balcony-sofa-183 | Stone upholstered sofa | sofa | 4500 | -2090 | 2160 | 885 | 890 | 60 | 90 |
| balcony-table-184 | Walnut table with dried grasses | table | 3150 | -1990 | 1330 | 680 | 870 | 60 | 90 |
| balcony-chair-185 | Ember reading chair | chair | 2050 | -3190 | 780 | 750 | 910 | 60 | 325 |
| balcony-lamp-186 | Linen tripod floor lamp | lamp | 4760 | -3490 | 510 | 510 | 1550 | 0 | 0 |
| balcony-beam-187 | Floating oak media console | beam | 1180 | -1870 | 340 | 2000 | 320 | 190 | 0 |
| balcony-beam-188 | Graphite display | beam | 1310 | -1870 | 60 | 1500 | 840 | 795 | 0 |
| balcony-light-189 | Warm downlight | light | 3030 | -1930 | 135 | 135 | 22 | 3180 | 0 |
| balcony-decor-190 | Potted Pothos | decor | 6290 | -1940 | 600 | 670 | 780 | 0 | 0 |
| balcony-chair-191 | Oak and cane lounge chair | chair | 6280 | 2650 | 710 | 680 | 870 | 0 | 180 |
| balcony-chair-192 | Oak and cane lounge chair | chair | 6280 | 980 | 710 | 680 | 870 | 0 | 0 |
| balcony-table-193 | Balcony tea table | table | 6280 | 1810 | 575 | 575 | 510 | 0 | 0 |
| floor-opening:stair:garden-stairs-25:floor:balcony | Return stair · oak and glass floor opening on First · Bedrooms & balcony | floor-opening | -275 | -2050 | 3440 | 2200 | 0 | 3850 | -90 |

| Opening | Host wall | Offset from center mm | Sill mm | Head mm |
|---|---|---|---|---|
| balcony-window-83 | balcony-wall-77 | -1980 | 690 | 2340 |
| balcony-window-84 | balcony-wall-77 | 1640 | 690 | 2340 |
| balcony-window-85 | balcony-wall-82 | 1950 | 695 | 2355 |
| balcony-window-86 | balcony-wall-82 | -1570 | 695 | 2355 |
| balcony-window-87 | balcony-wall-80 | 750 | 1110 | 2300 |
| balcony-window-99 | balcony-wall-80 | -570 | 1110 | 2300 |
| balcony-window-111 | balcony-wall-78 | -3350 | 710 | 2370 |
| balcony-window-112 | balcony-wall-78 | 3040 | 710 | 2370 |
| balcony-sliding-door-113 | balcony-wall-79 | -195 | 0 | 2320 |
| balcony-door-116 | balcony-wall-115 | 0 | 0 | 2250 |
| balcony-door-118 | balcony-wall-117 | 1275 | 0 | 2250 |
| balcony-door-121 | balcony-wall-120 | -640 | 0 | 2250 |

### Second · Suite & studio

| Object | Name | Type | X | Y | Width | Depth | Height | Elevation | Rotation |
|---|---|---|---|---|---|---|---|---|---|
| suite-wall-194 | West elevation | wall | -5300 | 0 | 7800 | 210 | 3180 | 0 | -90 |
| suite-wall-195 | Garden elevation | wall | -1075 | -3900 | 8450 | 210 | 3180 | 0 | 0 |
| suite-wall-196 | East elevation | wall | 3150 | 0 | 7800 | 210 | 3180 | 0 | 90 |
| suite-wall-197 | South elevation | wall | -1075 | 3900 | 8450 | 210 | 3180 | 0 | 180 |
| suite-window-198 | Graphite twin casement | window | -5300 | 1980 | 1750 | 210 | 1660 | 685 | -90 |
| suite-window-199 | Graphite twin casement | window | -5300 | -1640 | 1740 | 210 | 1660 | 685 | -90 |
| suite-window-200 | Graphite twin casement | window | -3290 | 3900 | 2010 | 210 | 845 | 1525 | 180 |
| suite-window-201 | Graphite twin casement | window | 230 | 3900 | 1980 | 210 | 1660 | 695 | 180 |
| suite-window-202 | Graphite twin casement | window | -3350 | -3900 | 2020 | 210 | 1660 | 710 | 0 |
| suite-window-203 | Graphite twin casement | window | 2010 | -3900 | 1590 | 210 | 1660 | 710 | 0 |
| suite-sliding-door-204 | Roof garden slider | sliding-door | 3150 | 730 | 1760 | 210 | 2320 | 0 | 90 |
| suite-wall-205 | Suite partition | wall | -1450 | 2400 | 3000 | 125 | 3180 | 0 | -90 |
| suite-wall-206 | Suite entry | wall | -1450 | 300 | 1200 | 125 | 3180 | 0 | -90 |
| suite-door-207 | Suite door | door | -1450 | 300 | 900 | 125 | 2250 | 0 | -90 |
| suite-wall-208 | En suite entry | wall | -3375 | 900 | 3850 | 125 | 3180 | 0 | 0 |
| suite-door-209 | En suite door | door | -2500 | 900 | 880 | 125 | 2250 | 0 | 0 |
| suite-room-210 | En suite | room | -3375 | 2400 | 3850 | 3000 | 3180 | 0 | 0 |
| suite-room-211 | Main bedroom | room | -3375 | -1500 | 3850 | 4800 | 3180 | 0 | 0 |
| suite-room-212 | Studio | room | 850 | 0 | 4600 | 7800 | 3180 | 0 | 0 |
| suite-wall-213 | Stair spine | wall | -1450 | -2100 | 3600 | 125 | 3180 | 0 | -90 |
| suite-wall-214 | Gallery spine | wall | 900 | -2100 | 3600 | 125 | 3180 | 0 | -90 |
| suite-beam-215 | Landing guard | beam | 315 | -295 | 1090 | 50 | 1040 | 0 | 0 |
| suite-beam-216 | Oak guard cap | beam | 315 | -295 | 1110 | 70 | 55 | 1040 | 0 |
| suite-light-217 | Warm downlight | light | -290 | 260 | 135 | 135 | 22 | 3180 | 0 |
| suite-decor-218 | Stonewashed area rug | decor | -3390 | -2100 | 3020 | 2720 | 18 | 0 | 0 |
| suite-bed-219 | Slatted oak platform bed | bed | -3390 | -2575 | 1940 | 2110 | 1080 | 60 | 0 |
| suite-wardrobe-220 | Oak floating-drawer nightstand | wardrobe | -4680 | -3420 | 466 | 425 | 470 | 60 | 180 |
| suite-wardrobe-221 | Oak floating-drawer nightstand | wardrobe | -2100 | -3420 | 466 | 425 | 470 | 60 | 180 |
| suite-decor-222 | Pleated linen curtains and blinds | decor | -3370 | -3710 | 2670 | 104 | 2350 | 350 | 180 |
| suite-lamp-223 | Matte black reading lamp | lamp | -4880 | -530 | 310 | 270 | 1450 | 0 | 0 |
| suite-light-224 | Warm downlight | light | -3490 | -1310 | 135 | 135 | 22 | 3180 | 0 |
| suite-wardrobe-225 | Wardrobe with Dressing Desk | wardrobe | -3950 | 460 | 2140 | 610 | 2230 | 0 | 0 |
| suite-decor-226 | Freestanding Soaking Tub | decor | -3680 | 3275 | 1690 | 820 | 620 | 0 | 0 |
| suite-decor-227 | Frameless Corner Shower | decor | -2040 | 3295 | 965 | 965 | 2020 | 0 | 0 |
| suite-decor-228 | Close-Coupled Toilet | decor | -1850 | 2100 | 390 | 635 | 810 | 0 | 270 |
| suite-decor-229 | Floating Oak Vanity | decor | -4050 | 1200 | 1370 | 460 | 520 | 440 | 180 |
| suite-beam-230 | Vanity mirror | beam | -4050 | 996 | 1233 | 40 | 890 | 1080 | 0 |
| suite-light-231 | Warm downlight | light | -3560 | 2380 | 135 | 135 | 22 | 3180 | 0 |
| suite-decor-232 | Stonewashed area rug | decor | 670 | 2260 | 2840 | 1850 | 18 | 0 | 0 |
| suite-chair-233 | Ivory barrel chair | chair | -590 | 2420 | 776 | 720 | 845 | 60 | 270 |
| suite-chair-234 | Ember reading chair | chair | 1910 | 2420 | 810 | 755 | 900 | 60 | 90 |
| suite-table-235 | Round woven coffee table | table | 660 | 2470 | 914 | 914 | 440 | 60 | 0 |
| suite-lamp-236 | Linen tripod floor lamp | lamp | -1050 | 3400 | 510 | 510 | 1550 | 0 | 0 |
| suite-decor-237 | Potted Pothos | decor | 2530 | 3370 | 540 | 530 | 700 | 0 | 0 |
| suite-wardrobe-238 | Walnut library wall | wardrobe | 1200 | -1550 | 2040 | 365 | 2210 | 0 | 90 |
| suite-table-239 | Oak studio desk | table | 2000 | -3430 | 1650 | 675 | 760 | 0 | 0 |
| suite-chair-240 | Oak and cane lounge chair | chair | 2160 | -2740 | 490 | 510 | 850 | 0 | 180 |
| suite-lamp-241 | Matte black reading lamp | lamp | 2820 | -2770 | 330 | 280 | 1520 | 0 | 0 |
| suite-light-242 | Warm downlight | light | 2200 | -1920 | 135 | 135 | 22 | 3180 | 0 |
| suite-light-243 | Reading nook pendant | light | 620 | 2590 | 135 | 135 | 22 | 3180 | 0 |
| dcIQ_XaRyT | East roof terrace | terrace | 4330 | 0 | 2150 | 8010 | 220 | 0 | 0 |
| suite-beam-244 | White parapet | beam | 4330 | 3929.5 | 2150 | 155 | 980 | 0 | 0 |
| suite-beam-245 | Drip-edge coping | beam | 4330 | 3940.5 | 2194 | 177 | 93 | 980 | 0 |
| suite-beam-246 | White parapet | beam | 4330 | -3927.5 | 2150 | 155 | 980 | 0 | 0 |
| suite-beam-247 | Drip-edge coping | beam | 4330 | -3938.5 | 2194 | 177 | 93 | 980 | 0 |
| suite-beam-250 | White parapet | beam | 5327.5 | 1 | 155 | 7702 | 980 | 0 | 0 |
| suite-beam-251 | Drip-edge coping | beam | 5338.5 | 1 | 177 | 7702 | 93 | 980 | 0 |
| suite-decor-252 | Potted Pothos | decor | 4200 | 2800 | 760 | 780 | 1000 | 0 | 0 |
| suite-chair-253 | Oak and cane lounge chair | chair | 4260 | -1600 | 710 | 680 | 870 | 0 | 180 |
| suite-chair-254 | Oak and cane lounge chair | chair | 4260 | -3220 | 710 | 680 | 870 | 0 | 0 |
| suite-table-255 | Teak side table | table | 4260 | -2410 | 500 | 500 | 465 | 0 | 0 |
| suite-beam-256 | Porcelain fascia | beam | -1055 | 4897.5 | 11190 | 105 | 600 | 3050 | 0 |
| suite-beam-257 | Porcelain fascia | beam | -1055 | -4687.5 | 11190 | 105 | 600 | 3050 | 0 |
| suite-beam-258 | Porcelain fascia | beam | -6597.5 | 105 | 105 | 9480 | 600 | 3050 | 0 |
| suite-beam-259 | Porcelain fascia | beam | 4487.5 | 105 | 105 | 9480 | 600 | 3050 | 0 |
| suite-column-260 | Honey cedar · fluted lining | column | -5975 | 105 | 1140 | 9480 | 45 | 3062 | 0 |
| suite-column-261 | Honey cedar · fluted lining | column | -1075 | 4425 | 8660 | 840 | 45 | 3062 | 0 |
| suite-column-262 | Honey cedar · fluted lining | column | 3845 | 105 | 1180 | 9480 | 45 | 3062 | 0 |
| suite-column-263 | Honey cedar · fluted lining | column | -1075 | -4320 | 8660 | 630 | 45 | 3062 | 0 |
| suite-light-264 | Warm downlight | light | -6000 | 2050 | 135 | 135 | 22 | 3060 | 0 |
| suite-light-265 | Warm downlight | light | -6000 | -1750 | 135 | 135 | 22 | 3060 | 0 |
| suite-light-266 | Warm downlight | light | -3850 | 4480 | 135 | 135 | 22 | 3060 | 0 |
| suite-light-267 | Warm downlight | light | -790 | 4480 | 135 | 135 | 22 | 3060 | 0 |
| suite-light-268 | Warm downlight | light | 2200 | 4480 | 135 | 135 | 22 | 3060 | 0 |
| BJRt2BOvUb | Flat roof · pale concrete | roof | -1055 | 105 | 10980 | 9480 | 470 | 3650 | 0 |
| suite-beam-269 | White parapet | beam | -1072.5 | 3907.5 | 8625 | 155 | 1150 | 3650 | 0 |
| suite-beam-270 | Drip-edge coping | beam | -1072.5 | 3918.5 | 8669 | 177 | 93 | 4800 | 0 |
| suite-beam-271 | White parapet | beam | -1072.5 | -3912.5 | 8625 | 155 | 1150 | 3650 | 0 |
| suite-beam-272 | Drip-edge coping | beam | -1072.5 | -3923.5 | 8669 | 177 | 93 | 4800 | 0 |
| suite-beam-273 | White parapet | beam | -5307.5 | -2.5 | 155 | 7665 | 1150 | 3650 | 0 |
| suite-beam-274 | Drip-edge coping | beam | -5318.5 | -2.5 | 177 | 7665 | 93 | 4800 | 0 |
| suite-beam-275 | White parapet | beam | 3162.5 | -2.5 | 155 | 7665 | 1150 | 3650 | 0 |
| suite-beam-276 | Drip-edge coping | beam | 3173.5 | -2.5 | 177 | 7665 | 93 | 4800 | 0 |
| floor-opening:stair:balcony-stairs-128:floor:suite | Return stair · oak and glass floor opening on Second · Suite & studio | floor-opening | -275 | -2050 | 3440 | 2200 | 0 | 7250 | -90 |

| Opening | Host wall | Offset from center mm | Sill mm | Head mm |
|---|---|---|---|---|
| suite-window-198 | suite-wall-194 | -1980 | 685 | 2345 |
| suite-window-199 | suite-wall-194 | 1640 | 685 | 2345 |
| suite-window-200 | suite-wall-197 | 2215 | 1525 | 2370 |
| suite-window-201 | suite-wall-197 | -1305 | 695 | 2355 |
| suite-window-202 | suite-wall-195 | -2275 | 710 | 2370 |
| suite-window-203 | suite-wall-195 | 3085 | 710 | 2370 |
| suite-sliding-door-204 | suite-wall-196 | 730 | 0 | 2320 |
| suite-door-207 | suite-wall-206 | 0 | 0 | 2250 |
| suite-door-209 | suite-wall-208 | 875 | 0 | 2250 |

## Curve study differences

Only the following records differ from the checked drawing. The south wall width is its 8,450 mm chord. Its centerline radius is 21460.744 mm and its arc length is 8505.5591 mm.

| Object | Name | Type | X | Y | Width | Depth | Height | Elevation | Rotation |
|---|---|---|---|---|---|---|---|---|---|
| suite-wall-197 | South elevation | wall | -1075 | 3900 | 8450 | 210 | 3180 | 0 | 180 |
| suite-window-200 | Graphite twin casement | window | -3290 | 4205.387 | 2010 | 210 | 845 | 1525 | 185.9241 |
| suite-window-201 | Graphite twin casement | window | 230 | 4280.2856 | 1980 | 210 | 1660 | 695 | 176.5138 |
| suite-wall-205 | Suite partition | wall | -1450 | 2608.3617 | 3416.7234 | 125 | 3180 | 0 | -90 |

## Verification

The editor schema and save/reload checks preserved 284 objects per copy. The automated audit checked the 32 walls, 30 hosted openings, 12 named room zones, nine enclosed spaces, two stair flights and two floor cuts. It also checked numeric dimensions and unit round trips for all objects. Browser checks used isolated local storage, floor switching, the area panel, meter and foot display, a one-meter edit, undo and redo, and 2D and 3D views. The signed-in upload flow was outside the test.
