import MapView, { Marker, type MapStyleElement } from "react-native-maps";
import { mix, palette } from "@/shared/theme";
import { PersonPin, YouPin } from "./NearbyPins";
import type { NearbyPerson } from "./sampleNearby";

/** The page's own grey with quiet roads, water and town names, so the photos stand out. */
const NIGHT_STYLE: MapStyleElement[] = [
  { elementType: "geometry", stylers: [{ color: palette.char }] },
  { elementType: "labels", stylers: [{ visibility: "off" }] },
  { featureType: "administrative", elementType: "geometry", stylers: [{ visibility: "off" }] },
  { featureType: "administrative.locality", elementType: "labels.text", stylers: [{ visibility: "on" }] },
  { featureType: "administrative.locality", elementType: "labels.text.fill", stylers: [{ color: mix(palette.char, "#FFFFFF", 0.45) }] },
  { featureType: "administrative.locality", elementType: "labels.text.stroke", stylers: [{ color: palette.char }] },
  { featureType: "poi", stylers: [{ visibility: "off" }] },
  { featureType: "transit", stylers: [{ visibility: "off" }] },
  { featureType: "road", elementType: "geometry", stylers: [{ visibility: "off" }] },
  { featureType: "road.highway", elementType: "geometry.fill", stylers: [{ visibility: "on" }, { color: mix(palette.char, "#FFFFFF", 0.14) }] },
  { featureType: "water", elementType: "geometry", stylers: [{ color: mix(palette.char, palette.tide, 0.3) }] },
];

type Props = {
  center: { latitude: number; longitude: number };
  people: NearbyPerson[];
  selectedId: string | null;
  onSelect: (person: NearbyPerson | null) => void;
};

/** People on a map, each at the rough area of their latest photo. */
export function NearbyMap({ center, people, selectedId, onSelect }: Props) {
  return (
    <MapView
      style={{ flex: 1 }}
      initialRegion={{ latitude: center.latitude - 0.11, longitude: center.longitude + 0.04, latitudeDelta: 0.8, longitudeDelta: 0.62 }}
      customMapStyle={NIGHT_STYLE}
      userInterfaceStyle="dark"
      showsPointsOfInterests={false}
      toolbarEnabled={false}
      onPress={(event) => {
        if (event.nativeEvent.action !== "marker-press") onSelect(null);
      }}
    >
      <Marker coordinate={center} anchor={{ x: 0.5, y: 0.25 }} accessibilityLabel="You">
        <YouPin />
      </Marker>
      {people.map((person) => (
        <Marker
          key={person.id}
          coordinate={{ latitude: person.latitude, longitude: person.longitude }}
          anchor={{ x: 0.5, y: 0.35 }}
          zIndex={person.id === selectedId ? 2 : 1}
          onPress={() => onSelect(person)}
          accessibilityLabel={person.username}
        >
          <PersonPin person={person} selected={person.id === selectedId} />
        </Marker>
      ))}
    </MapView>
  );
}
