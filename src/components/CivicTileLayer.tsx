import React, { useEffect, useRef, useState } from 'react';
import { TileLayer } from 'react-leaflet';

export type TileProviderKind = 'civic' | 'street' | 'topo' | 'carto';

export const BASEMAP_LABELS: Record<TileProviderKind, string> = {
  civic: 'Civic Canvas',
  street: 'OSM Street',
  topo: 'Hydro Topo',
  carto: 'CARTO Positron',
};

interface CivicTileLayerProps {
  preferredProvider?: TileProviderKind;
  onProviderChange?: (provider: TileProviderKind) => void;
}

export const CivicTileLayer: React.FC<CivicTileLayerProps> = ({
  preferredProvider,
  onProviderChange,
}) => {
  const rawCartoKey = (import.meta.env.VITE_CARTO_API_KEY as string | undefined)?.trim() ?? '';
  const hasCartoKey = rawCartoKey.length > 0;

  const initialProvider: TileProviderKind =
    preferredProvider ?? (hasCartoKey ? 'carto' : 'civic');

  const [provider, setProvider] = useState<TileProviderKind>(initialProvider);
  const errorCountRef = useRef(0);

  useEffect(() => {
    if (preferredProvider) {
      errorCountRef.current = 0;
      if (preferredProvider === 'carto' && !hasCartoKey) {
        setProvider('civic');
      } else {
        setProvider(preferredProvider);
      }
    }
  }, [preferredProvider, hasCartoKey]);

  useEffect(() => {
    onProviderChange?.(provider);
  }, [provider, onProviderChange]);

  const handleTileError = (fallbackTo: TileProviderKind) => {
    errorCountRef.current += 1;
    if (errorCountRef.current >= 2 && provider !== fallbackTo) {
      errorCountRef.current = 0;
      setProvider(fallbackTo);
    }
  };

  if (provider === 'carto' && hasCartoKey) {
    return (
      <TileLayer
        key="carto-positron"
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>'
        url={`https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png?api_key=${encodeURIComponent(
          rawCartoKey
        )}`}
        maxZoom={19}
        eventHandlers={{
          tileerror: () => handleTileError('civic'),
        }}
      />
    );
  }

  if (provider === 'street') {
    return (
      <TileLayer
        key="osm-raster"
        className="osm-editorial-tiles"
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        maxNativeZoom={19}
        maxZoom={19}
        eventHandlers={{
          tileerror: () => handleTileError('civic'),
        }}
      />
    );
  }

  if (provider === 'topo') {
    return (
      <TileLayer
        key="esri-topo"
        className="topo-editorial-tiles"
        attribution='Tiles &copy; <a href="https://www.esri.com/">Esri</a>, HERE, Garmin, USGS, &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}"
        maxNativeZoom={16}
        maxZoom={18}
        eventHandlers={{
          tileerror: () => handleTileError('civic'),
        }}
      />
    );
  }

  return (
    <>
      <TileLayer
        key="esri-civic-base"
        className="civic-canvas-tiles"
        attribution='Basemap &copy; <a href="https://www.esri.com/">Esri</a>, HERE, Garmin, FAO, NOAA, &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}"
        maxNativeZoom={16}
        maxZoom={18}
        eventHandlers={{
          tileerror: () => handleTileError('street'),
        }}
      />
      <TileLayer
        key="esri-civic-reference"
        className="civic-reference-tiles"
        url="https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}"
        maxNativeZoom={16}
        maxZoom={18}
        pane="overlayPane"
      />
    </>
  );
};
