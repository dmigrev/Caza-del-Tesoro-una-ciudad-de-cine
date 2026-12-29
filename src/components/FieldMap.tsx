import React, { useEffect, useMemo, useRef } from 'react';
import {
  AdvancedMarker,
  Map as GoogleMap,
  useMap,
  type MapMouseEvent,
} from '@vis.gl/react-google-maps';
import type { LatLngPoint, StageDoc, TeamDoc } from '../types';
import { parseWktToPolygon } from '../lib/geo';

export interface FieldMapStage {
  id: string;
  order: number;
  title: string;
  lat: number;
  lng: number;
  radiusMeters: number;
  polygonWkt: string;
  state?: 'completed' | 'active' | 'locked' | 'selected' | 'preview';
}

interface FieldMapProps {
  center: LatLngPoint;
  zoom?: number;
  stages: FieldMapStage[];
  userLocation?: LatLngPoint | null;
  teams?: TeamDoc[];
  selectedStageId?: string | null;
  onSelectStage?: (stageId: string) => void;
  onMapClick?: (coords: LatLngPoint) => void;
  fitBoundsTrigger?: string;
  className?: string;
}

/**
 * Renders geofence Circles, imported Moodle Polygons, and the route Polyline imperatively
 * using refs to prevent React re-render flicker and adhere to SDK overlay lifecycle rules.
 */
const GeofenceOverlays: React.FC<{
  stages: FieldMapStage[];
  fitBoundsTrigger?: string;
}> = ({ stages, fitBoundsTrigger }) => {
  const map = useMap();
  const circlesRef = useRef<google.maps.Circle[]>([]);
  const polygonsRef = useRef<google.maps.Polygon[]>([]);
  const routeLineRef = useRef<google.maps.Polyline | null>(null);
  const lastFitKeyRef = useRef<string>('');

  useEffect(() => {
    if (!map || typeof google === 'undefined' || !google.maps) return;

    // Clear previous overlays
    circlesRef.current.forEach((c) => c.setMap(null));
    polygonsRef.current.forEach((p) => p.setMap(null));
    routeLineRef.current?.setMap(null);
    circlesRef.current = [];
    polygonsRef.current = [];

    if (stages.length >= 2) {
      routeLineRef.current = new google.maps.Polyline({
        path: stages.map((s) => ({ lat: s.lat, lng: s.lng })),
        geodesic: true,
        strokeColor: '#262626',
        strokeOpacity: 0.45,
        strokeWeight: 2,
        icons: [
          {
            icon: {
              path: 'M 0,-1 0,1',
              strokeOpacity: 0.85,
              scale: 2.5,
            },
            offset: '0',
            repeat: '12px',
          },
        ],
        map,
      });
    }

    for (const st of stages) {
      const isSelected = st.state === 'selected' || st.state === 'active';
      const isCompleted = st.state === 'completed';
      const strokeColor = isCompleted ? '#262626' : isSelected ? '#262626' : '#C99B1D';
      const fillColor = isCompleted ? '#262626' : isSelected ? '#FED560' : '#FED560';
      const fillOpacity = isSelected ? 0.3 : isCompleted ? 0.14 : 0.18;

      const polyPts = st.polygonWkt ? parseWktToPolygon(st.polygonWkt) : [];
      if (polyPts.length >= 3) {
        const polygon = new google.maps.Polygon({
          paths: polyPts,
          strokeColor,
          strokeOpacity: 0.9,
          strokeWeight: isSelected ? 2.5 : 1.75,
          fillColor,
          fillOpacity,
          clickable: false,
          map,
        });
        polygonsRef.current.push(polygon);
      } else {
        const circle = new google.maps.Circle({
          center: { lat: st.lat, lng: st.lng },
          radius: Math.max(10, st.radiusMeters),
          strokeColor,
          strokeOpacity: 0.9,
          strokeWeight: isSelected ? 2.5 : 1.75,
          fillColor,
          fillOpacity,
          clickable: false,
          map,
        });
        circlesRef.current.push(circle);
      }
    }

    return () => {
      circlesRef.current.forEach((c) => c.setMap(null));
      polygonsRef.current.forEach((p) => p.setMap(null));
      routeLineRef.current?.setMap(null);
      circlesRef.current = [];
      polygonsRef.current = [];
      routeLineRef.current = null;
    };
  }, [map, stages]);

  useEffect(() => {
    if (!map || !fitBoundsTrigger || fitBoundsTrigger === lastFitKeyRef.current) return;
    if (typeof google === 'undefined' || !google.maps || stages.length === 0) return;

    lastFitKeyRef.current = fitBoundsTrigger;
    const bounds = new google.maps.LatLngBounds();
    stages.forEach((s) => {
      bounds.extend({ lat: s.lat, lng: s.lng });
      const poly = s.polygonWkt ? parseWktToPolygon(s.polygonWkt) : [];
      poly.forEach((p) => bounds.extend(p));
    });
    if (stages.length === 1) {
      map.panTo({ lat: stages[0].lat, lng: stages[0].lng });
      map.setZoom(17);
    } else {
      map.fitBounds(bounds, 56);
    }
  }, [map, stages, fitBoundsTrigger]);

  return null;
};

export const FieldMap: React.FC<FieldMapProps> = ({
  center,
  zoom = 16,
  stages,
  userLocation,
  teams,
  selectedStageId,
  onSelectStage,
  onMapClick,
  fitBoundsTrigger,
  className = 'w-full h-full min-h-[320px]',
}) => {
  const safeCenter = useMemo<LatLngPoint>(() => {
    if (Number.isFinite(center.lat) && Number.isFinite(center.lng)) {
      return { lat: center.lat, lng: center.lng };
    }
    return { lat: 41.6523, lng: -4.7245 };
  }, [center.lat, center.lng]);

  const handleClick = (e: MapMouseEvent) => {
    if (!onMapClick) return;
    const ll = e.detail.latLng;
    if (ll && Number.isFinite(ll.lat) && Number.isFinite(ll.lng)) {
      onMapClick({ lat: ll.lat, lng: ll.lng });
    }
  };

  const hasMapsKey = Boolean(import.meta.env.VITE_GOOGLE_MAPS_API_KEY);

  if (!hasMapsKey) {
    return (
      <div className={`relative overflow-hidden bg-[#F2ECE0] border border-[#E4DDCB] flex flex-col items-center justify-center p-6 text-center ${className}`}>
        <p className="text-sm font-semibold text-[#262626]">Vista previa del mapa no disponible</p>
        <p className="text-xs text-[#57524A] mt-1 max-w-xs">
          Reinicia la vista previa o comprueba que Google Maps esté activo para ver las zonas ({stages.length} {stages.length === 1 ? 'etapa' : 'etapas'}).
        </p>
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden bg-[#F2ECE0] ${className}`}>
      <GoogleMap
        mapId="DEMO_MAP_ID"
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        defaultCenter={safeCenter}
        defaultZoom={zoom}
        gestureHandling="greedy"
        disableDefaultUI={false}
        streetViewControl={false}
        mapTypeControl={false}
        fullscreenControl={false}
        clickableIcons={false}
        onClick={handleClick}
        style={{ width: '100%', height: '100%' }}
      >
        <GeofenceOverlays stages={stages} fitBoundsTrigger={fitBoundsTrigger} />

        {stages.map((st) => {
          const isSelected = st.id === selectedStageId || st.state === 'selected';
          const isActive = st.state === 'active';
          const isCompleted = st.state === 'completed';

          return (
            <AdvancedMarker
              key={st.id}
              position={{ lat: st.lat, lng: st.lng }}
              title={`${st.order + 1}. ${st.title}`}
              zIndex={isSelected || isActive ? 30 : 10}
              onClick={() => onSelectStage?.(st.id)}
            >
              <button
                type="button"
                className={`flex items-center justify-center rounded-full border-2 shadow-md transition-transform focus:outline-none ${
                  isSelected || isActive
                    ? 'w-10 h-10 bg-[#FED560] border-[#262626] text-[#262626] scale-110'
                    : isCompleted
                    ? 'w-8 h-8 bg-[#FFF3CC] border-[#262626] text-[#262626]'
                    : 'w-8 h-8 bg-white border-[#C99B1D] text-[#262626]'
                }`}
                aria-label={`Etapa ${st.order + 1}: ${st.title}`}
              >
                <span className="font-mono text-xs font-semibold tabular-nums">
                  {st.order + 1}
                </span>
              </button>
            </AdvancedMarker>
          );
        })}

        {userLocation && (
          <AdvancedMarker position={userLocation} title="Tu ubicación GPS" zIndex={50}>
            <div className="relative flex items-center justify-center">
              <div className="w-7 h-7 rounded-full bg-[#FED560]/35 border border-[#262626]/40 flex items-center justify-center">
                <div className="w-3.5 h-3.5 rounded-full bg-[#262626] border-2 border-[#FED560] shadow" />
              </div>
            </div>
          </AdvancedMarker>
        )}

        {teams?.map((team) =>
          Number.isFinite(team.lastLat) && Number.isFinite(team.lastLng) ? (
            <AdvancedMarker
              key={team.id}
              position={{ lat: team.lastLat, lng: team.lastLng }}
              title={`${team.name} — ${team.score} pts`}
              zIndex={40}
            >
              <div className="px-2 py-0.5 rounded-md bg-[#262626] text-white text-[11px] font-medium shadow border border-white/80 whitespace-nowrap">
                {team.name}
              </div>
            </AdvancedMarker>
          ) : null
        )}
      </GoogleMap>
    </div>
  );
};

export function stageDocToMapStage(
  stage: StageDoc,
  state: FieldMapStage['state']
): FieldMapStage {
  return {
    id: stage.id,
    order: stage.order,
    title: stage.title,
    lat: stage.lat,
    lng: stage.lng,
    radiusMeters: stage.radiusMeters,
    polygonWkt: stage.polygonWkt,
    state,
  };
}
