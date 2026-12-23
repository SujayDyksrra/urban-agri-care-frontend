import type { TreatmentText } from './treatmentsMs';

/**
 * English care tips, copied from the backend's treatments.json. The app gets them from the server; this copy only lets
 * a saved plan or step change language later, because each line pairs with the same line in treatmentsMs.ts.
 * When treatments.json changes, change both files (a test compares them).
 */
export const treatmentsEn: Record<string, TreatmentText> = {
  "Chilli___Anthracnose": {
    "description": "A fungal disease caused by Colletotrichum species that produces sunken dark lesions on fruit, often with pink to orange spore masses, and dark spots on leaves and stems.",
    "quick_fixes": [
      "Remove and destroy infected fruit, leaves and stems.",
      "Avoid overhead irrigation and harvest fruit promptly once ripe.",
      "Apply a labelled fungicide according to the product schedule."
    ],
    "prevention": [
      "Use certified disease-free seed and transplants.",
      "Rotate away from chillies, peppers and tomatoes for at least two years.",
      "Keep the canopy open and avoid working among wet plants."
    ]
  },
  "Chilli___Damping_Off": {
    "description": "A soil-borne disease caused by fungi such as Pythium and Rhizoctonia that rots seeds and collapses seedlings at the soil line.",
    "quick_fixes": [
      "Remove and discard collapsed seedlings and the surrounding soil.",
      "Improve drainage and reduce watering of the seed bed.",
      "Apply a labelled damping-off fungicide if losses continue."
    ],
    "prevention": [
      "Use clean seed-raising mix and sterilised containers.",
      "Sow thinly and keep the seed bed warm and well ventilated.",
      "Avoid overwatering and overcrowding of seedlings."
    ]
  },
  "Chilli___Leaf_Curl_Virus": {
    "description": "A begomovirus spread by whiteflies that causes upward curling, puckering and yellowing of leaves and stunts plant growth. There is no cure.",
    "quick_fixes": [
      "Remove and destroy infected plants to reduce virus spread.",
      "Control whiteflies with traps, soap sprays or approved products.",
      "Do not save seed from affected plants."
    ],
    "prevention": [
      "Use resistant chilli varieties where available.",
      "Use yellow sticky traps and screen nursery or greenhouse openings.",
      "Control weeds that can harbour whiteflies around the crop."
    ]
  },
  "Chilli___Leaf_Spot": {
    "description": "A fungal disease caused by Cercospora species that produces circular brown spots with pale grey centres on chilli leaves and can cause premature leaf drop.",
    "quick_fixes": [
      "Remove and destroy heavily spotted leaves.",
      "Improve airflow by spacing and pruning plants.",
      "Apply a labelled fungicide if spots continue to spread."
    ],
    "prevention": [
      "Rotate away from chillies and other solanaceous crops.",
      "Water at the base and avoid overhead irrigation.",
      "Remove crop debris at the end of the season."
    ]
  },
  "Chilli___Veinal_Mottle_Virus": {
    "description": "A potyvirus spread by aphids that causes light and dark green mottling along the veins, leaf distortion and reduced fruit set. There is no cure.",
    "quick_fixes": [
      "Remove and destroy infected plants; do not compost them.",
      "Control aphids with approved products and monitor new growth.",
      "Disinfect tools and hands between plants."
    ],
    "prevention": [
      "Use certified virus-free seed and resistant varieties where available.",
      "Control weeds that can harbour aphids around the crop.",
      "Inspect new growth regularly for mottling and aphid activity."
    ]
  },
  "Chilli___Whitefly": {
    "description": "A sap-sucking insect that clusters on leaf undersides, causes yellowing and stunted growth, and produces honeydew that leads to sooty mould. It also spreads viruses.",
    "quick_fixes": [
      "Spray leaf undersides with insecticidal soap or a labelled product.",
      "Remove heavily infested leaves and dispose of them.",
      "Hang yellow sticky traps to monitor and reduce adult numbers."
    ],
    "prevention": [
      "Check leaf undersides regularly, especially in warm weather.",
      "Encourage natural predators such as ladybirds and parasitic wasps.",
      "Screen nursery and greenhouse openings to keep adults out."
    ]
  },
  "Chilli___Yellowish": {
    "description": "General yellowing (chlorosis) of chilli leaves, often caused by nutrient deficiency, water stress or an early virus infection rather than a single pathogen.",
    "quick_fixes": [
      "Check soil moisture and correct over- or under-watering.",
      "Feed with a balanced fertiliser containing micronutrients.",
      "Remove leaves that are severely yellowed and inspect for pests."
    ],
    "prevention": [
      "Keep soil pH and fertility within the recommended range.",
      "Water consistently and mulch to stabilise soil moisture.",
      "Monitor new growth for yellowing that spreads to the whole plant."
    ]
  },
  "Chilli___healthy": {
    "description": "The leaf shows no visible symptoms of disease or pest damage.",
    "quick_fixes": [
      "Continue the current watering and feeding programme.",
      "Check the undersides of leaves for early pest activity."
    ],
    "prevention": [
      "Water at the base to keep foliage dry.",
      "Rotate beds each season and mulch to reduce splash."
    ]
  },
  "Pepper,_bell___Bacterial_spot": {
    "description": "A bacterial disease caused by Xanthomonas species that produces water-soaked spots turning brown with yellow halos on leaves and fruit.",
    "quick_fixes": [
      "Remove and destroy infected leaves and fruit.",
      "Apply a labelled copper-based bactericide as directed.",
      "Stop overhead watering and water only at the base."
    ],
    "prevention": [
      "Rotate away from peppers, tomatoes and other solanaceous crops for two to three years.",
      "Use certified disease-free seed and transplants.",
      "Avoid handling plants when foliage is wet."
    ]
  },
  "Pepper,_bell___healthy": {
    "description": "The leaf shows no visible symptoms of disease or pest damage.",
    "quick_fixes": [
      "Continue the current watering and feeding programme.",
      "Check the undersides of leaves for early pest activity."
    ],
    "prevention": [
      "Water at the base to keep foliage dry.",
      "Rotate beds each season and mulch to reduce splash."
    ]
  },
  "Potato___Early_blight": {
    "description": "A fungal disease caused by Alternaria solani that produces dark brown target-like spots on older leaves and can reduce yield.",
    "quick_fixes": [
      "Remove and destroy badly affected lower leaves.",
      "Apply a labelled fungicide from the first symptoms.",
      "Keep plants adequately watered and fed to reduce stress."
    ],
    "prevention": [
      "Rotate away from potatoes and tomatoes for at least two years.",
      "Mulch to prevent soil splash onto lower leaves.",
      "Plant certified disease-free seed potatoes."
    ]
  },
  "Potato___Late_blight": {
    "description": "A fast-spreading disease caused by Phytophthora infestans that causes large water-soaked lesions, white mould on leaf undersides and rapid plant collapse.",
    "quick_fixes": [
      "Remove and destroy infected plants immediately; do not compost them.",
      "Apply a protectant fungicide to remaining healthy plants.",
      "Harvest and store tubers only from unaffected plants."
    ],
    "prevention": [
      "Plant certified disease-free seed potatoes.",
      "Avoid overhead irrigation and long periods of leaf wetness.",
      "Monitor weather forecasts and treat preventively in high-risk periods."
    ]
  },
  "Potato___healthy": {
    "description": "The leaf shows no visible symptoms of disease or pest damage.",
    "quick_fixes": [
      "Continue the current watering and hilling programme.",
      "Scout neighbouring plants for early blight symptoms."
    ],
    "prevention": [
      "Rotate crops and use certified seed potatoes.",
      "Water at the base and avoid evening irrigation."
    ]
  },
  "Rice___Bacterial_Leaf_Blight": {
    "description": "A bacterial disease caused by Xanthomonas oryzae pv. oryzae that produces water-soaked streaks turning yellow to white, and can cause wilting of young plants.",
    "quick_fixes": [
      "Drain the field and avoid further overhead irrigation where possible.",
      "Remove and destroy severely infected plants.",
      "Apply a labelled bactericide only where permitted and recommended."
    ],
    "prevention": [
      "Plant resistant rice varieties where available.",
      "Use certified disease-free seed and avoid excessive nitrogen.",
      "Rotate crops and manage straw residue between seasons."
    ]
  },
  "Rice___Brown_Spot": {
    "description": "A fungal disease caused by Bipolaris oryzae that produces oval brown spots with grey centres on leaves, and can also discolour grain.",
    "quick_fixes": [
      "Apply a labelled fungicide if spots are spreading on young plants.",
      "Remove or incorporate infected crop residue after harvest.",
      "Maintain balanced nutrition to reduce plant stress."
    ],
    "prevention": [
      "Use certified disease-free seed treated against seed-borne fungi.",
      "Rotate away from rice for at least one season.",
      "Keep nitrogen and water balanced to avoid plant stress."
    ]
  },
  "Rice___Leaf_Blast": {
    "description": "A fungal disease caused by Magnaporthe oryzae that produces diamond or spindle-shaped lesions with grey centres and brown margins on leaves.",
    "quick_fixes": [
      "Apply a labelled blast fungicide when lesions first appear.",
      "Avoid excessive nitrogen that produces soft, susceptible growth.",
      "Remove or incorporate infected residue after harvest."
    ],
    "prevention": [
      "Plant blast-resistant rice varieties where available.",
      "Rotate crops and manage straw residue between seasons.",
      "Keep the field evenly watered and avoid prolonged leaf wetness."
    ]
  },
  "Rice___Leaf_scald": {
    "description": "A fungal disease caused by Microdochium oryzae that produces zonate brown lesions starting at the leaf tip and spreading down the leaf.",
    "quick_fixes": [
      "Remove and destroy severely affected leaves where practical.",
      "Apply a labelled fungicide if symptoms are spreading.",
      "Reduce plant stress by keeping water and nutrition balanced."
    ],
    "prevention": [
      "Use certified disease-free seed and resistant varieties where available.",
      "Avoid excessive nitrogen and overcrowded planting.",
      "Remove crop residue and rotate away from rice between seasons."
    ]
  },
  "Rice___Sheath_Blight": {
    "description": "A fungal disease caused by Rhizoctonia solani that produces oval greenish-grey lesions on the leaf sheath, which can spread to the leaves and cause lodging.",
    "quick_fixes": [
      "Apply a labelled fungicide when lesions appear on the upper sheaths.",
      "Drain the field briefly to reduce humidity around the base of the plants.",
      "Remove or incorporate infected residue after harvest."
    ],
    "prevention": [
      "Avoid dense planting and excessive nitrogen.",
      "Rotate away from rice and manage straw residue between seasons.",
      "Use resistant varieties where available and keep the field evenly watered."
    ]
  },
  "Rice___healthy": {
    "description": "The leaf shows no visible symptoms of disease or pest damage.",
    "quick_fixes": [
      "Continue the current irrigation and fertiliser programme.",
      "Scout neighbouring areas for early disease symptoms."
    ],
    "prevention": [
      "Rotate crops and manage residue each season.",
      "Keep nitrogen and water balanced to avoid plant stress."
    ]
  },
  "Tomato___Bacterial_spot": {
    "description": "A bacterial disease caused by Xanthomonas species that produces small water-soaked spots turning dark brown with yellow halos on leaves and fruit.",
    "quick_fixes": [
      "Remove and destroy infected leaves and fruit.",
      "Apply a labelled copper-based product according to the label.",
      "Stop overhead watering and avoid working among wet plants."
    ],
    "prevention": [
      "Use certified disease-free seed and transplants.",
      "Rotate away from tomatoes and peppers for two to three years.",
      "Disinfect tools and hands between plants."
    ]
  },
  "Tomato___Early_blight": {
    "description": "A fungal disease caused by Alternaria solani that produces dark brown concentric target-like spots, usually starting on older lower leaves.",
    "quick_fixes": [
      "Remove severely affected leaves using clean tools.",
      "Avoid wetting the foliage when watering.",
      "Improve air circulation around the plants."
    ],
    "prevention": [
      "Keep the growing area clean.",
      "Avoid overhead watering where possible.",
      "Monitor new leaves for additional symptoms."
    ]
  },
  "Tomato___Late_blight": {
    "description": "A rapidly spreading disease caused by Phytophthora infestans that produces large greasy grey-green lesions with white mould on leaf undersides.",
    "quick_fixes": [
      "Remove and destroy infected plants immediately; do not compost them.",
      "Apply a protectant fungicide to remaining healthy plants.",
      "Keep foliage dry and improve ventilation around plants."
    ],
    "prevention": [
      "Avoid overhead watering and evening irrigation.",
      "Plant certified disease-free transplants.",
      "Monitor weather and treat preventively during cool, wet periods."
    ]
  },
  "Tomato___Leaf_Mold": {
    "description": "A fungal disease favoured by high humidity that causes pale green to yellow patches on the upper leaf and olive-green mould underneath.",
    "quick_fixes": [
      "Remove affected leaves and increase ventilation.",
      "Reduce humidity by improving airflow and spacing.",
      "Apply a labelled fungicide if conditions remain humid."
    ],
    "prevention": [
      "Keep greenhouse humidity below about 85 percent.",
      "Water at the base and avoid wetting foliage.",
      "Prune lower leaves to improve air movement."
    ]
  },
  "Tomato___Septoria_leaf_spot": {
    "description": "A fungal disease caused by Septoria lycopersici that produces small circular spots with grey centres and dark margins on lower leaves.",
    "quick_fixes": [
      "Remove and destroy infected lower leaves.",
      "Mulch the soil surface to prevent splash dispersal.",
      "Apply a labelled fungicide if spots continue to spread."
    ],
    "prevention": [
      "Stake and prune plants for better airflow.",
      "Rotate away from tomatoes for at least two years.",
      "Avoid overhead irrigation and remove crop debris."
    ]
  },
  "Tomato___Spider_mites Two-spotted_spider_mite": {
    "description": "A piercing-sucking mite that causes pale stippling on leaves, fine webbing and bronzing, and thrives in hot, dry conditions.",
    "quick_fixes": [
      "Spray leaf undersides with water to disrupt mite colonies.",
      "Apply insecticidal soap or a labelled miticide as directed.",
      "Remove heavily infested leaves and dispose of them."
    ],
    "prevention": [
      "Avoid drought stress with consistent irrigation.",
      "Encourage natural predators such as predatory mites.",
      "Check leaf undersides regularly during hot, dry weather."
    ]
  },
  "Tomato___Target_Spot": {
    "description": "A fungal disease caused by Corynespora cassiicola that produces brown lesions with concentric rings on leaves, stems and fruit.",
    "quick_fixes": [
      "Remove infected leaves and fruit from the plant and soil.",
      "Improve airflow by pruning and spacing plants.",
      "Apply a labelled fungicide if lesions are spreading."
    ],
    "prevention": [
      "Rotate away from tomatoes and other hosts.",
      "Avoid overhead irrigation and long leaf wetness.",
      "Remove crop debris at the end of the season."
    ]
  },
  "Tomato___Tomato_Yellow_Leaf_Curl_Virus": {
    "description": "A virus spread by whiteflies that causes upward curling, yellowing and stunting of leaves and severely reduces fruit set. There is no cure.",
    "quick_fixes": [
      "Remove and destroy infected plants to reduce virus spread.",
      "Control whiteflies with traps, soap sprays or approved products.",
      "Do not save seed from affected plants."
    ],
    "prevention": [
      "Use resistant tomato varieties where available.",
      "Use yellow sticky traps and screen greenhouse openings.",
      "Control weeds that can harbour whiteflies around the crop."
    ]
  },
  "Tomato___Tomato_mosaic_virus": {
    "description": "A highly stable virus spread by contact and contaminated tools that causes mottled light and dark green leaves, distortion and stunting. There is no cure.",
    "quick_fixes": [
      "Remove and destroy infected plants; do not compost them.",
      "Disinfect tools and hands thoroughly between plants.",
      "Avoid handling plants after using tobacco products."
    ],
    "prevention": [
      "Use resistant varieties and certified virus-free seed.",
      "Disinfect pruning tools with a suitable product between plants.",
      "Wash hands before working in the crop and control weeds."
    ]
  },
  "Tomato___healthy": {
    "description": "The model classified the submitted leaf as healthy.",
    "quick_fixes": [
      "Continue appropriate watering.",
      "Provide suitable sunlight and growing conditions."
    ],
    "prevention": [
      "Inspect leaves regularly.",
      "Monitor the plant for changes in colour or growth."
    ]
  }
};
