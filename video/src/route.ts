// Stops for the "route" overlay, in real coordinates (decimal degrees, west/south negative).
// Only dots and a dashed line are drawn, never a coastline, so the map cannot misplace land.
export type Stop = { id: string; label: string; lat: number; lon: number };

export const ROUTES: Record<string, Stop[]> = {
  "atlantico-sul-1922": [
    { id: "lisboa", label: "Lisboa", lat: 38.72, lon: -9.14 },
    { id: "las-palmas", label: "Las Palmas", lat: 28.12, lon: -15.43 },
    { id: "mindelo", label: "Mindelo", lat: 16.89, lon: -24.99 },
    { id: "praia", label: "Praia", lat: 14.92, lon: -23.51 },
    { id: "penedos", label: "Penedos", lat: 0.92, lon: -29.35 },
    { id: "noronha", label: "F. de Noronha", lat: -3.85, lon: -32.42 },
    { id: "recife", label: "Recife", lat: -8.05, lon: -34.88 },
    { id: "rio", label: "Rio de Janeiro", lat: -22.91, lon: -43.17 },
  ],
  // LATI, 1939–1941 (Pegorin 2023; Pezzillo 2014). Villa Cisneros is today's Dakhla.
  "lati-1939": [
    { id: "roma", label: "Roma", lat: 41.9, lon: 12.5 },
    { id: "sevilha", label: "Sevilha", lat: 37.39, lon: -5.98 },
    { id: "villa-cisneros", label: "Villa Cisneros", lat: 23.68, lon: -15.96 },
    { id: "sal", label: "Sal", lat: 16.74, lon: -22.94 },
    { id: "recife", label: "Recife", lat: -8.05, lon: -34.88 },
    { id: "rio", label: "Rio de Janeiro", lat: -22.91, lon: -43.17 },
  ],
  // Brazilian Submarine Telegraph Company cable, 1874 (Royal Museums Greenwich STC/15; Figueiredo 2023; Pesquisa FAPESP 2024).
  "cabo-1874": [
    { id: "carcavelos", label: "Carcavelos", lat: 38.68, lon: -9.34 },
    { id: "madeira", label: "Madeira", lat: 32.65, lon: -16.91 },
    { id: "mindelo", label: "São Vicente", lat: 16.89, lon: -24.99 },
    { id: "pernambuco", label: "Pernambuco", lat: -8.05, lon: -34.88 },
  ],
  // The seven stops of the diaspora week (plan 2026-11-09), in geographic order from Praia.
  "diaspora-2026": [
    { id: "praia", label: "Cabo Verde", lat: 14.92, lon: -23.51 },
    { id: "dakar", label: "Dakar", lat: 14.69, lon: -17.44 },
    { id: "sao-tome", label: "São Tomé", lat: 0.34, lon: 6.73 },
    { id: "roma", label: "Roma", lat: 41.9, lon: 12.5 },
    { id: "roterdao", label: "Roterdão", lat: 51.92, lon: 4.48 },
    { id: "burela", label: "Burela", lat: 43.66, lon: -7.36 },
    { id: "new-bedford", label: "New Bedford", lat: 41.64, lon: -70.93 },
    { id: "buenos-aires", label: "Argentina", lat: -34.6, lon: -58.38 },
  ],
};
