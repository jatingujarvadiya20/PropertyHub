'use strict';

/*
 * Room/facility-only photos for demo listings of type "pg".
 * No people, no gender-specific scenes — only rooms, beds and bathrooms.
 */
const PG_PHOTO_IDS = [
  '5137980',  // clean hostel dorm room with bunk beds
  '5137986',  // dorm bunk beds with privacy curtains and storage
  '35165103', // warm dorm room with wooden bunk beds
  '6890406',  // bathroom with toilet and sink
  '12870114', // neat bedroom with a wooden bunk bed
  '5137981',  // close-up of a minimalist bunk bed
  '11062931', // minimal bedroom with a wooden bed
  '12444956', // shared bathroom with showers and sinks
  '27199015', // bed, nightstand and study gadgets
  '32677196', // quiet bedroom with simple furniture
  '5137982',  // hostel room with a bunk bed and door
  '7546608',  // bathroom with a glass shower and sink
  '38253346', // vacant hostel dorm with metal bunk beds
  '31488380', // simple bedroom interior
  '6903157',  // bedroom design with a made bed
  '6899357',  // washroom with shower, sink and washing machine
  '8089268',  // cozy bedroom interior
  '34496701', // tidy hotel-style room
];

/*
 * Earlier demo IDs that are not reused above. Shared IDs are intentionally
 * omitted so `updatePgImages.js` stays idempotent: every old gallery contains
 * at least one of these, while a new gallery contains none of them.
 */
const LEGACY_PG_PHOTO_IDS = [
  '5158458', '5158461', '5158497', '5158491', '5158963', '7969092',
  '4907183', '4907235', '5158468', '5158463', '41248972', '4907208',
];

const pgImageUrl = (i) => {
  const id = PG_PHOTO_IDS[((i % PG_PHOTO_IDS.length) + PG_PHOTO_IDS.length) % PG_PHOTO_IDS.length];
  return `https://images.pexels.com/photos/${id}/pexels-photo-${id}.jpeg?auto=compress&cs=tinysrgb&w=1400`;
};

const pgGallery = (start = 0) => [0, 1, 2, 3].map((n) => ({
  url: pgImageUrl(start + n),
  isCover: n === 0,
  caption: '',
}));

module.exports = { PG_PHOTO_IDS, LEGACY_PG_PHOTO_IDS, pgImageUrl, pgGallery };
