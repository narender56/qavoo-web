'use client';

import { useEffect, useRef, useState } from 'react';
import Script from 'next/script';
import { validPin } from '../lib/partner-wizard.mjs';

export function KitchenMapPicker({ mapsKey, onConfirm }) {
  const [ready,setReady] = useState(false);
  const [busy,setBusy] = useState(true);
  const [error,setError] = useState('');
  const [candidate,setCandidate] = useState(null);
  const search = useRef(null);
  const mapElement = useRef(null);

  useEffect(() => {
    const previousReady = window.qavooPartnerMapsReady;
    const previousFailure = window.gm_authFailure;
    const onReady = () => setReady(true);
    const onFailure = () => {
      setReady(false);
      setBusy(false);
      setCandidate(null);
      setError('Google Maps could not open. Enter the address manually.');
      if (typeof previousFailure === 'function') previousFailure();
    };
    window.qavooPartnerMapsReady = onReady;
    window.gm_authFailure = onFailure;
    return () => {
      if (window.qavooPartnerMapsReady === onReady) window.qavooPartnerMapsReady = previousReady ?? (() => {});
      if (window.gm_authFailure === onFailure) window.gm_authFailure = previousFailure;
    };
  },[]);

  useEffect(() => {
    if (ready) return;
    const timer = setTimeout(() => {
      setBusy(false);
      setError('The map is taking longer to open. You can enter your address manually.');
    },9000);
    return () => clearTimeout(timer);
  },[ready]);

  useEffect(() => {
    if (!ready) return;
    let active = true;
    let revision = 0;
    let autocomplete;
    let selection;
    let marker;
    let mapClick;
    const failed = () => {
      if (active) setError('Google Maps could not find a location. Try another search or enter the address manually.');
    };
    async function initialize() {
      try {
        const maps = window.google.maps;
        const [{Map},{PlaceAutocompleteElement}] = await Promise.all([maps.importLibrary('maps'),maps.importLibrary('places')]);
        if (!active) return;
        const preview = new Map(mapElement.current,{center:{lat:17.385,lng:78.4867},zoom:11,
          gestureHandling:'cooperative',mapTypeControl:false,streetViewControl:false,fullscreenControl:false,clickableIcons:false});
        function showPin(point) {
          marker?.setMap(null);
          const overlay = new maps.OverlayView();
          const icon = document.createElement('span');
          icon.className = 'apply-map-pin';
          icon.setAttribute('aria-hidden','true');
          overlay.onAdd = () => overlay.getPanes().overlayLayer.append(icon);
          overlay.draw = () => {
            const pixel = overlay.getProjection()?.fromLatLngToDivPixel(point);
            if (pixel) { icon.style.left = `${pixel.x}px`; icon.style.top = `${pixel.y}px`; }
          };
          overlay.onRemove = () => icon.remove();
          overlay.setMap(preview);
          marker = overlay;
        }
        autocomplete = new PlaceAutocompleteElement({includedRegionCodes:['in']});
        autocomplete.placeholder = 'Search street or landmark';
        autocomplete.setAttribute('aria-label','Find a kitchen address on Google Maps');
        selection = async event => {
          const current = ++revision;
          setCandidate(null);
          setBusy(true);
          setError('');
          try {
            const place = event.placePrediction.toPlace();
            await place.fetchFields({fields:['formattedAddress','location','addressComponents']});
            if (!active || current !== revision) return;
            const latitude = place.location?.lat();
            const longitude = place.location?.lng();
            const address = place.formattedAddress;
            if (!address || !validPin(latitude,longitude)) return failed();
            const locality = place.addressComponents?.find(component => component.types.includes('locality'))?.longText ?? '';
            const district = place.addressComponents?.find(component => component.types.some(type => type.startsWith('sublocality')))?.longText;
            preview.setCenter(place.location);
            preview.setZoom(17);
            showPin(place.location);
            setCandidate({latitude,longitude,address,locality:[district,locality].filter(Boolean).join(', ')});
          } catch { if (current === revision) failed(); }
          finally { if (active && current === revision) setBusy(false); }
        };
        mapClick = preview.addListener('click',async event => {
          const point = event.latLng;
          if (!point) return;
          const current = ++revision;
          const latitude = point.lat();
          const longitude = point.lng();
          if (!validPin(latitude,longitude)) return;
          showPin(point);
          setCandidate({latitude,longitude,address:'',locality:''});
          setError('');
          setBusy(true);
          try {
            const {Geocoder} = await maps.importLibrary('geocoding');
            const {results} = await new Geocoder().geocode({location:point});
            if (!active || current !== revision) return;
            const address = results[0]?.formatted_address;
            if (!address) return setError('Enter the address for this pin.');
            setCandidate(value => value && !value.address ? {...value,address} : value);
          } catch { if (active && current === revision) setError('Enter the address for this pin.'); }
          finally { if (active && current === revision) setBusy(false); }
        });
        autocomplete.addEventListener('gmp-select',selection);
        autocomplete.addEventListener('gmp-error',failed);
        search.current.append(autocomplete);
        setBusy(false);
        setError('');
      } catch { if (active) { setBusy(false); failed(); } }
    }
    initialize();
    return () => {
      active = false;
      marker?.setMap(null);
      mapClick?.remove();
      autocomplete?.removeEventListener('gmp-select',selection);
      autocomplete?.removeEventListener('gmp-error',failed);
      autocomplete?.remove();
    };
  },[ready]);

  const parameters = new URLSearchParams({key:mapsKey,v:'quarterly',loading:'async',callback:'qavooPartnerMapsReady',
    auth_referrer_policy:'origin',region:'IN'});
  return <div className="apply-map">
    <Script src={`https://maps.googleapis.com/maps/api/js?${parameters}`} strategy="afterInteractive"
      onReady={() => {if (window.google?.maps?.importLibrary) setReady(true);}}
      onError={() => {setBusy(false);setError('The map could not open. Enter your address manually.');}}/>
    <div ref={search}/>
    <div className="apply-map-preview" ref={mapElement} role="region" aria-label="Kitchen location map"/>
    <p className="apply-muted">Search for an address or tap the map to select the kitchen’s location.</p>
    {busy && <p role="status">Checking Google Maps…</p>}
    {error && <p role="status" className="apply-muted">{error}</p>}
    {candidate && <>
      <label className="field">Address for this pin
        <input value={candidate.address} maxLength={500} onChange={event => {
          const address = event.target.value;
          setCandidate(previous => previous && ({...previous,address}));
        }}/>
      </label>
      <button className="button button-outline" type="button" disabled={!candidate.address.trim()}
        onClick={() => onConfirm({...candidate,address:candidate.address.trim()})}>Confirm kitchen location</button>
    </>}
  </div>;
}
