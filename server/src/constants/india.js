'use strict';

/**
 * Indian states and union territories with representative cities and centres.
 * Used by the seed generator and by the PG/search APIs for nationwide coverage.
 * Coordinates are [longitude, latitude] to match GeoJSON.
 */
const INDIA = [
  { state: 'Andhra Pradesh', cities: [['Visakhapatnam', 83.2185, 17.6868], ['Vijayawada', 80.6480, 16.5062]] },
  { state: 'Arunachal Pradesh', cities: [['Itanagar', 93.6053, 27.0844]] },
  { state: 'Assam', cities: [['Guwahati', 91.7362, 26.1445]] },
  { state: 'Bihar', cities: [['Patna', 85.1376, 25.5941]] },
  { state: 'Chhattisgarh', cities: [['Raipur', 81.6296, 21.2514]] },
  { state: 'Goa', cities: [['Panaji', 73.8278, 15.4909]] },
  { state: 'Gujarat', cities: [['Ahmedabad', 72.5714, 23.0225], ['Surat', 72.8311, 21.1702], ['Vadodara', 73.1812, 22.3072], ['Rajkot', 70.8022, 22.3039], ['Gandhinagar', 72.6794, 23.2156], ['Jamnagar', 70.0697, 22.4707]] },
  { state: 'Haryana', cities: [['Gurugram', 77.0266, 28.4595], ['Faridabad', 77.3178, 28.4089]] },
  { state: 'Himachal Pradesh', cities: [['Shimla', 77.1734, 31.1048]] },
  { state: 'Jharkhand', cities: [['Ranchi', 85.3096, 23.3441]] },
  { state: 'Karnataka', cities: [['Bengaluru', 77.5946, 12.9716], ['Mysuru', 76.6394, 12.2958]] },
  { state: 'Kerala', cities: [['Kochi', 76.2673, 9.9312], ['Thiruvananthapuram', 76.9366, 8.5241]] },
  { state: 'Madhya Pradesh', cities: [['Indore', 75.8577, 22.7196], ['Bhopal', 77.4126, 23.2599]] },
  { state: 'Maharashtra', cities: [['Mumbai', 72.8777, 19.0760], ['Pune', 73.8567, 18.5204], ['Nagpur', 79.0882, 21.1458]] },
  { state: 'Manipur', cities: [['Imphal', 93.9063, 24.6637]] },
  { state: 'Meghalaya', cities: [['Shillong', 91.3662, 25.4670]] },
  { state: 'Mizoram', cities: [['Aizawl', 92.7176, 23.7275]] },
  { state: 'Nagaland', cities: [['Kohima', 94.1086, 25.6751]] },
  { state: 'Odisha', cities: [['Bhubaneswar', 85.0985, 20.9517]] },
  { state: 'Punjab', cities: [['Ludhiana', 75.8573, 30.9010], ['Amritsar', 74.8723, 31.6340]] },
  { state: 'Rajasthan', cities: [['Jaipur', 75.7873, 26.9124], ['Jodhpur', 73.0243, 26.2389]] },
  { state: 'Sikkim', cities: [['Gangtok', 88.6065, 27.3389]] },
  { state: 'Tamil Nadu', cities: [['Chennai', 80.2707, 13.0827], ['Coimbatore', 76.9558, 11.0168]] },
  { state: 'Telangana', cities: [['Hyderabad', 78.4867, 17.3850]] },
  { state: 'Tripura', cities: [['Agartala', 91.9882, 23.9408]] },
  { state: 'Uttar Pradesh', cities: [['Lucknow', 80.9462, 26.8467], ['Noida', 77.3910, 28.5355], ['Varanasi', 82.9739, 25.3176]] },
  { state: 'Uttarakhand', cities: [['Dehradun', 78.0322, 30.3165]] },
  { state: 'West Bengal', cities: [['Kolkata', 88.3639, 22.5726]] },
  { state: 'Andaman and Nicobar Islands', cities: [['Port Blair', 92.6586, 11.7401]], unionTerritory: true },
  { state: 'Chandigarh', cities: [['Chandigarh', 76.7794, 30.7333]], unionTerritory: true },
  { state: 'Dadra and Nagar Haveli and Daman and Diu', cities: [['Daman', 72.8328, 20.3974]], unionTerritory: true },
  { state: 'Delhi', cities: [['New Delhi', 77.2090, 28.6139]], unionTerritory: true },
  { state: 'Jammu and Kashmir', cities: [['Srinagar', 74.7896, 34.0840], ['Jammu', 74.8570, 32.7266]], unionTerritory: true },
  { state: 'Ladakh', cities: [['Leh', 77.5771, 34.1526]], unionTerritory: true },
  { state: 'Lakshadweep', cities: [['Kavaratti', 72.6347, 10.5667]], unionTerritory: true },
  { state: 'Puducherry', cities: [['Puducherry', 79.8083, 11.9416]], unionTerritory: true },
];

const MAJOR_CITIES = new Set([
  'Mumbai', 'Pune', 'Bengaluru', 'Delhi', 'New Delhi', 'Gurugram', 'Noida', 'Hyderabad',
  'Chennai', 'Kolkata', 'Ahmedabad', 'Jaipur', 'Lucknow', 'Kochi', 'Chandigarh',
]);

// Tier-1 rental markets keep premium demo rents; other major cities stay affordable.
const TIER1_CITIES = new Set([
  'Mumbai', 'Pune', 'Bengaluru', 'Delhi', 'New Delhi', 'Gurugram', 'Noida',
  'Hyderabad', 'Chennai', 'Kolkata',
]);

const ALL_CITIES = INDIA.flatMap(({ state, cities }) => cities.map(([city, lng, lat]) => ({ city, state, lng, lat })));
const CITY_LOOKUP = Object.fromEntries(ALL_CITIES.map((c) => [c.city.toLowerCase(), c]));
const STATES = INDIA.map(({ state, unionTerritory }) => ({ name: state, unionTerritory: Boolean(unionTerritory) }));

module.exports = { INDIA, ALL_CITIES, CITY_LOOKUP, STATES, MAJOR_CITIES, TIER1_CITIES };
