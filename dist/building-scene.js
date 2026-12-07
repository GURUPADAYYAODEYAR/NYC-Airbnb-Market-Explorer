"use strict";

const buildingZoom=12.5;
const buildingTiles="https://tiles.openfreemap.org/planet";

function buildingMessage(text) {
  const status=document.querySelector("#building-status");
  if(status && status.textContent!==text) status.textContent=text;
}

function buildingGeometry() {
  if(state.dimensions!=="3D") return null;
  return new deck.MVTLayer({
    id:"city-building-mesh",
    data:buildingTiles,
    minZoom:14,zoomOffset:1,
    maxZoom:14,
    tileSize:256,
    maxRequests:6,
    maxCacheSize:64,

    binary:false,
    loadOptions:{mvt:{layers:["building"]}},
    filled:true,
    stroked:false,
    extruded:true,
    getElevation:feature=>Math.max(2,(Number(feature.properties.render_height)||8)),
    getFillColor:feature=>Number(feature.properties.render_height)>100?[209,216,219]:[184,195,199],
    material:{ambient:.54,diffuse:.76,shininess:22,specularColor:[94,104,112]},
    onViewportLoad:tiles=>{
      if(state.dimensions!=="3D") return;
      if(currentCamera.zoom<buildingZoom) {
        buildingMessage("Zoom in to see individual buildings.");
        return;
      }
      const count=tiles.reduce((total,tile)=>total+(tile.content?.length||0),0);
      if(count) buildingMessage(number.format(count)+" building footprints loaded in view.");
      else buildingMessage("No building footprints loaded here. Pan toward a developed area or try another neighborhood.");
    },
    onTileError:()=>{
      if(state.dimensions==="3D") buildingMessage("Some building tiles could not load. Pan or zoom to try another view.");
    },
  });
}
