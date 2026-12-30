import { useEffect, useMemo, useState } from "react";
import { MapContainer, TileLayer, Marker, useMapEvents } from "react-leaflet";
import MarkerClusterGroup from "react-leaflet-cluster";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import "./Listings.css";
import api from "../api";

const priceIcon = (price) =>
  L.divIcon({
    className: "price-pin",
    html: `<span>$${price}</span>`,
    iconSize: [60, 28],
    iconAnchor: [30, 14],
  });

// map ruke (pan/zoom khatam) tab bounds bhejo
function BoundsWatcher({ onChange }) {
  const map = useMapEvents({ moveend: () => onChange(map.getBounds()) });
  useEffect(() => onChange(map.getBounds()), []); // pehli baar
  return null;
}

export default function Listings() {
  const [all, setAll] = useState([]);
  const [bounds, setBounds] = useState(null);
  const [limit, setLimit] = useState(30);

  useEffect(() => {
    api.get("/listings").then(({ data }) => setAll(data.listings));
  }, []);

  // markers sirf tab banenge jab data aaye, map hilne par dobara nahi
  const markers = useMemo(
    () =>
      all.map((l) => (
        <Marker key={l.id} position={[l.lat, l.lng]} icon={priceIcon(l.price)} />
      )),
    [all]
  );

  // map ke andar wali listings (browser mein filter, instant)
  const visible = useMemo(() => {
    if (!bounds) return [];
    return all.filter((l) => bounds.contains([l.lat, l.lng]));
  }, [all, bounds]);

  const handleBounds = (b) => {
    setBounds(b);
    setLimit(30); // map hilne par list top se shuru
  };

  return (
    <div className="listing-page">
      <div className="listing-left">
        <div className="count">{visible.length} stays in this area</div>

        {visible.slice(0, limit).map((l) => (
          <div className="card" key={l.id}>
            <img src={l.image} alt={l.title} loading="lazy" width="120" height="90" />
            <div>
              <div className="title">{l.title}</div>
              <div className="loc">{l.location}</div>
              <div className="price">${l.price} / night</div>
            </div>
          </div>
        ))}

        {visible.length > limit && (
          <button className="more" onClick={() => setLimit(limit + 30)}>
            Show more
          </button>
        )}
      </div>

      <div className="listing-right">
        <MapContainer center={[28.61, 77.21]} zoom={11} style={{ height: "100%", width: "100%" }}>
          <TileLayer
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            attribution="&copy; OpenStreetMap contributors"
          />
          <BoundsWatcher onChange={handleBounds} />
          <MarkerClusterGroup chunkedLoading>{markers}</MarkerClusterGroup>
        </MapContainer>
      </div>
    </div>
  );
}