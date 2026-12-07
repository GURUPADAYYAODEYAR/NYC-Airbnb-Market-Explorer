"use strict";

const mapCamera = {longitude:-73.987,latitude:40.754,zoom:13.7,pitch:62,bearing:-25};
const overviewCamera = {longitude:-73.95,latitude:40.71,zoom:9.55};
const sceneCameras = {
  midtown:{longitude:-73.987,latitude:40.754,zoom:13.7},
  downtown:{longitude:-74.009,latitude:40.713,zoom:14},
  brooklyn:{longitude:-73.958,latitude:40.716,zoom:14},
  astoria:{longitude:-73.922,latitude:40.764,zoom:14},
  bronx:{longitude:-73.920,latitude:40.824,zoom:14},
  staten:{longitude:-74.079,latitude:40.642,zoom:14},
};
const mapColors = {
  price: [[174,217,204],[101,189,169],[36,144,127],[14,95,89]],
  supply: [[210,217,251],[151,169,241],[93,116,219],[57,73,163]],
};
let mapView;
let orbitFrame;
const cameraPitches={top:0,side:80,perspective:mapCamera.pitch};
let currentCamera = {...mapCamera};

function closeMap() {
  stopMapOrbit();
  mapView?.finalize();
  mapView = undefined;
}

function mapLayer(detailed) {
  const metric=state.mapMetric;
  return new deck.GeoJsonLayer({
    id:detailed?"neighborhood-detail":"neighborhood-overview", data:mapFeatures, extruded:!detailed&&state.dimensions==="3D", filled:true,
    wireframe:true, pickable:true, autoHighlight:true, highlightColor:[255,216,133,180],
    getFillColor:feature=>{
      const key=featureArea(feature);
      const summary=mapSummaries.get(key);
      if(key===state.mapArea) return [243,169,72,detailed?100:255];
      if(!summary?.count) return [180,195,202,60];
      const value=metric==="price"?summary.mid:summary.count;
      const thresholds=metric==="price"?[100,200,350]:[25,75,200];
      return [...mapColors[metric][thresholds.filter(limit=>value>=limit).length],detailed?105:250];
    },
    updateTriggers:{getFillColor:[state.mapArea,metric]},
    getLineColor:[234,249,245],
    getElevation:feature=>{
      const summary=mapSummaries.get(featureArea(feature));
      if(!summary?.count) return 15;
      return metric==="price"?Math.min(2200,summary.mid*3.1):Math.min(2500,Math.sqrt(summary.count)*104);
    },
  });
}

function streetTiles() {
  return new deck.TileLayer({
    id:"nyc-streets",
    data:"https://basemap.nationalmap.gov/arcgis/rest/services/USGSTopo/MapServer/tile/{z}/{y}/{x}",
    tileSize:256,minZoom:8,maxZoom:19,maxRequests:6,
    extent:[-74.31,40.46,-73.64,40.93],
    onTileLoad:()=>{
      const host=document.querySelector("#map-webgl");
      if(host) host.dataset.streets="loaded";
    },
    onTileError:()=>{
      const message=document.querySelector("#map-availability");
      if(message) message.hidden=false;
    },
    renderSubLayers:props=>{
      const {west,south,east,north}=props.tile.bbox;
      return new deck.BitmapLayer(props,{data:null,image:props.data,bounds:[west,south,east,north]});
    },
  });
}

const listingPriceBands=[
  {limit:100,label:"Under $100",color:[0,168,150],radius:2.7},
  {limit:200,label:"$100–199",color:[57,117,246],radius:3.2},
  {limit:350,label:"$200–349",color:[151,68,235],radius:3.8},
  {limit:Infinity,label:"$350+",color:[244,71,144],radius:4.4},
];
const listingBand=price=>listingPriceBands.find(band=>price<band.limit);

function listingPriceLegend() {
  return '<span class="legend-heading">Listing price / night</span>'+listingPriceBands.map(band=>
    '<span><i style="background:rgb('+band.color.join(",")+')"></i>'+band.label+'</span>').join("")+
    '<span><i style="background:#e58a2c"></i>Selected listing</span>';
}

function listingPins() {
  return new deck.ScatterplotLayer({
    id:"nyc-airbnb-listings",data:mapListings,pickable:true,autoHighlight:true,
    getPosition:row=>[row[8],row[7],12],
    radiusUnits:"pixels",
    getRadius:row=>row[5]===state.listingId?8:listingBand(row[3]).radius,
    getFillColor:row=>row[5]===state.listingId?[229,138,44]:[...listingBand(row[3]).color,225],
    stroked:true,lineWidthUnits:"pixels",getLineWidth:1,getLineColor:[255,255,255,220],
    updateTriggers:{getRadius:[state.listingId],getFillColor:[state.listingId]},
    parameters:{depthCompare:"always",depthWriteEnabled:false},
  });
}

function marketMapLayers() {
  const pins=state.pins==="show"?listingPins():null;
  if(state.mapMode==="listings") return [streetTiles(),buildingGeometry(),pins];
  return [streetTiles(),mapLayer(false),mapLayer(true),buildingGeometry(),new deck.TextLayer({
    id:"borough-labels",
    data:[
      {name:"Manhattan",position:[-73.978,40.776,650]},
      {name:"Bronx",position:[-73.866,40.849,500]},
      {name:"Queens",position:[-73.804,40.726,550]},
      {name:"Brooklyn",position:[-73.948,40.637,550]},
      {name:"Staten Island",position:[-74.155,40.589,550]},
    ],
    getPosition:point=>point.position,
    getText:point=>point.name,
    getColor:[15,47,46],
    getSize:13,
    fontFamily:"system-ui",
    fontWeight:700,
    background:true,
    getBackgroundColor:[246,253,251,215],
    backgroundPadding:[5,2],
    billboard:true,
    parameters:{depthCompare:"always",depthWriteEnabled:false},
  }),pins];
}
function cameraTransition(camera) {
  if(reducedMotion.matches || !mapView) return camera;
  return {...camera,transitionDuration:540,transitionEasing:t=>t*t*(3-2*t),
    transitionInterpolator:new deck.LinearInterpolator(["longitude","latitude","zoom","pitch","bearing"])};
}

function showMapSelection(key,focusMap=false) {
  state.mapArea=key;
  state.listingId="";
  const details=document.querySelector("#map-selection");
  details.innerHTML=mapSelection();
  pulseUpdate(details);
  const filter=document.querySelector('[data-key="mapArea"]');
  filter.value=key;
  filter.dispatchEvent(new Event("sync-filter"));
  document.querySelector("#map-overlay-label").textContent=key || "New York City";
  const props={layers:marketMapLayers()};
  if(focusMap&&state.dimensions==="3D"&&currentCamera.zoom<buildingZoom) {
    const center=neighborhoodCenter(key);
    if(center) {
      currentCamera={...currentCamera,longitude:center[0],latitude:center[1],zoom:14};
      props.initialViewState=cameraTransition(currentCamera);
    }
  }
  mapView?.setProps(props);
  document.querySelectorAll(".fallback-map [data-area]").forEach(path=>{
    path.classList.toggle("selected",path.dataset.area===key);
  });
}

function showListing(id,focusMap=false) {
  const listing=mapListings.find(row=>row[5]===id);
  if(!listing) return;
  state.listingId=id;
  const details=document.querySelector("#map-selection");
  details.innerHTML=listingDetails();
  pulseUpdate(details);
  const props={layers:marketMapLayers()};
  if(focusMap) {
    stopMapOrbit();
    currentCamera={...currentCamera,latitude:listing[7],longitude:listing[8],zoom:Math.max(14,currentCamera.zoom)};
    props.initialViewState=cameraTransition(currentCamera);
  }
  mapView?.setProps(props);
}

function mountMap() {
  const stage=document.querySelector("#map-stage");
  if(!stage) return;
  if(!window.deck || !document.createElement("canvas").getContext("webgl2")) {
    document.querySelector("#map-availability").hidden=false;
    buildingMessage("This browser cannot render the 3D building layer.");
    return;
  }
  const fallback=stage.querySelector(".fallback-map");
  const host=stage.querySelector("#map-webgl");
  function onError(error) {
    console.error(error);
    fallback.hidden=false;
    host.hidden=true;
    document.querySelector("#map-availability").hidden=false;
  }
  host.hidden=false;
  host.addEventListener("pointerdown",stopMapOrbit);
  host.addEventListener("wheel",stopMapOrbit,{passive:true});
  try {
    mapView=new deck.Deck({
      parent:host, width:"100%",height:"100%",
      views:new deck.MapView({id:"market-map"}),
      initialViewState:currentCamera, controller:{minZoom:8,maxZoom:19,maxPitch:state.dimensions==="2D"?0:82,dragRotate:state.dimensions==="3D"},
      layers:marketMapLayers(),
      layerFilter:({layer,viewport})=>{
        const buildingDetail=state.dimensions==="3D"&&viewport.zoom>=buildingZoom;
        if(layer.id.startsWith("neighborhood-overview")||layer.id.startsWith("borough-labels")) return !buildingDetail;
        if(layer.id.startsWith("neighborhood-detail")) return buildingDetail;
        return true;
      },
      onViewStateChange:({viewState})=>{
        currentCamera=viewState;
        syncCameraPreset();
        if(state.dimensions==="3D"&&viewState.zoom<buildingZoom) buildingMessage("Zoom in to see individual buildings.");
      },
      onLoad:()=>{
        host.dataset.ready="true";
        fallback.hidden=true;
        syncCameraPreset();
        if(state.dimensions==="3D"&&currentCamera.zoom<buildingZoom) buildingMessage("Zoom in to see individual buildings.");
      },
      onError,
      onClick:({object})=>{
        if(!object) return;
        if(Array.isArray(object)) showListing(object[5]);
        else showMapSelection(featureArea(object),true);
      },
      getTooltip:({object})=>{
        if(!object) return null;
        if(Array.isArray(object)) return {text:(object[6]||"Airbnb listing")+"\n"+listingMoney.format(object[3])+" per night"};
        const key=featureArea(object);
        const summary=mapSummaries.get(key);
        return {text:key+"\n"+(summary?.count?fmt(summary.mid)+" median · "+number.format(summary.count)+" listings":"No priced listings")};
      },
    });
  } catch(error) {
    onError(error);
  }
}

function resetMap() {
  stopMapOrbit();
  currentCamera={...mapCamera,...(state.mapMode==="listings"?sceneCameras[state.scene]:overviewCamera),
    pitch:state.dimensions==="3D"?mapCamera.pitch:0,bearing:state.dimensions==="3D"?mapCamera.bearing:0};
  mapView?.setProps({initialViewState:cameraTransition(currentCamera)});
}






function syncCameraPreset() {
  for(const button of document.querySelectorAll("[data-camera-preset]")) {
    const selected=Math.abs(currentCamera.pitch-cameraPitches[button.dataset.cameraPreset])<.5;
    button.setAttribute("aria-pressed",String(selected));
  }
}

function changeMapCamera(update) {
  if(!mapView) return;
  stopMapOrbit();
  currentCamera={...currentCamera,...update};
  mapView.setProps({initialViewState:cameraTransition(currentCamera)});
  syncCameraPreset();
}

function rotateMap(degrees) {
  changeMapCamera({bearing:currentCamera.bearing+degrees});
}

function setCameraPreset(preset) {
  if(Object.hasOwn(cameraPitches,preset)) changeMapCamera({pitch:cameraPitches[preset]});
}

function stopMapOrbit() {
  if(orbitFrame!==undefined) cancelAnimationFrame(orbitFrame);
  orbitFrame=undefined;
  const button=document.querySelector("[data-orbit-map]");
  if(button) {
    button.setAttribute("aria-pressed","false");
    button.textContent="360° orbit";
  }
}

function toggleMapOrbit() {
  if(orbitFrame!==undefined) {
    stopMapOrbit();
    return;
  }
  if(!mapView) return;
  const button=document.querySelector("[data-orbit-map]");
  button.setAttribute("aria-pressed","true");
  button.textContent="Stop orbit";
  const {longitude,latitude,zoom,pitch,bearing}=currentCamera;
  const orbitCamera={longitude,latitude,zoom,pitch:pitch<15?mapCamera.pitch:pitch,bearing};
  const started=performance.now();
  const duration=12000;
  function orbit(now) {
    const progress=Math.min(1,(now-started)/duration);
    const angle=progress*360;
    currentCamera={...orbitCamera,bearing:bearing+angle};
    mapView.setProps({initialViewState:currentCamera});
    if(progress<1) orbitFrame=requestAnimationFrame(orbit);
    else stopMapOrbit();
  }
  orbitFrame=requestAnimationFrame(orbit);
}

function toggleMapFullscreen() {
  const button=document.querySelector("[data-expand-map]");
  if(!button) return;
  const expanded=document.body.dataset.mapExpanded!=="true";
  if(expanded) document.body.dataset.mapExpanded="true";
  else delete document.body.dataset.mapExpanded;
  button.setAttribute("aria-pressed",String(expanded));
  button.textContent=expanded?"Exit full screen":"Full screen";
  button.focus({preventScroll:true});
}
