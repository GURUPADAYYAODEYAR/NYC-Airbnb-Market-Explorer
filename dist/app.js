
"use strict";

const content = document.querySelector("#content");
const money = new Intl.NumberFormat("en-US", {style:"currency",currency:"USD",maximumFractionDigits:0});
const number = new Intl.NumberFormat("en-US");
const listingMoney = new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"});
const escape = value => String(value).replace(/[&<>"']/g, char => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
const fmt = value => value == null ? "—" : money.format(value);
const unique = values => [...new Set(values)].sort();
const areaKey = (borough, area) => borough + " · " + area;
const areaOf = row => areaKey(row[0],row[1]);
const state = {listingSort:"median",boroughSort:"name",boroughDirection:1,exampleGuests:"",borough:"",room:"",mapArea:"",mapMode:"listings",scene:"midtown",pins:"show",listingId:"",mapMetric:"price",dimensions:"3D",scenarioRate:"50",left:"Queens · Astoria",right:"Brooklyn · Williamsburg",compareRoom:"Entire home/apt",area:"Queens · Astoria",estimateRoom:"Entire home/apt",guests:"2"};
let market, history, mapFeatures, shapes, rooms, areas, boroughs, mapSummaries, mapListings;

function stats(rows) {
  const prices = rows.map(row => row[3]).sort((a,b) => a-b);
  const quantile = fraction => {
    if (!prices.length) return null;
    const index = (prices.length-1)*fraction;
    return prices[Math.floor(index)] + (prices[Math.ceil(index)]-prices[Math.floor(index)])*(index%1);
  };
  return {count:prices.length, low:quantile(.25), mid:quantile(.5), high:quantile(.75)};
}

function select(label, key, choices) {
  return '<label>'+escape(label)+'<select data-key="'+key+'">'+choices.map(([value, name]) =>
    '<option value="'+escape(value)+'"'+(value===state[key]?' selected':'')+'>'+escape(name)+'</option>').join("")+'</select></label>';
}

const options = values => values.map(value => [value,value]);
const withAll = (values, label) => [["",label],...options(values)];
const roomChoices = () => options(rooms);
const metric = (label, value) => '<div class="metric"><span>'+label+'</span><strong>'+value+'</strong></div>';
const panel = (title, body) => '<section class="panel"><h2>'+title+'</h2>'+body+'</section>';

function filtered() {
  return market.rows.filter(row => (!state.borough || row[0]===state.borough) && (!state.room || row[2]===state.room));
}

function marketFilters() {
  return '<section class="panel filters">'+select("Borough","borough",withAll(boroughs,"All boroughs"))+
    select("Room type","room",withAll(rooms,"All room types"))+'</section>';
}

function hero(title, sentence, map=false) {
  return '<section class="hero'+(map?' hero-grid':'')+'"><div><p class="date">NYC listing snapshot · '+escape(market.snapshot)+'</p><h1>'+
    title+'</h1><p>'+sentence+'</p></div>'+(map?'<div class="hero-map" aria-hidden="true">'+svgMap()+'</div>':'')+'</section>';
}

function bars(items, format=number) {
  const maximum = Math.max(1,...items.map(item=>item[1]));
  return '<div class="bars">'+items.map(([label,value])=>'<div><div class="bar-head"><span>'+escape(label)+'</span><strong>'+
    (value==null?'—':escape(format.format(value)))+'</strong></div><div class="track"><div class="bar-fill" style="width:'+
    ((value||0)/maximum*100)+'%"></div></div></div>').join("")+'</div>';
}

function trendChart(borough="",room="") {
  const data=history.map(snapshot=>{
    const group=snapshot.groups.find(row=>row[0]===borough&&row[1]===room);
    return group?{date:snapshot.date,price:group[3],count:group[2]}:null;
  }).filter(Boolean);
  if(data.length<2) return '<p class="empty-message">Two or more snapshots are needed for a trend.</p>';
  const min=Math.min(...data.map(entry=>entry.price));
  const max=Math.max(...data.map(entry=>entry.price));
  const step=Math.max(5,Math.ceil((max-min)/15)*5);
  const bottom=Math.max(0,Math.floor(min/step)*step-step);
  const top=Math.ceil(max/step)*step+step;
  const x=index=>82+index*(440/(data.length-1));
  const y=price=>166-(price-bottom)/(top-bottom)*132;
  const ticks=Array.from({length:4},(_,i)=>bottom+i*(top-bottom)/3);
  const grid=ticks.map(value=>'<path class="gridline" d="M62 '+y(value)+'H540"/><text x="53" y="'+(y(value)+4)+
    '" text-anchor="end">'+fmt(value)+'</text>').join("");
  const points=data.map((entry,i)=>'<circle class="point" cx="'+x(i)+'" cy="'+y(entry.price)+'" r="5"><title>'+
    escape(entry.date+' · '+fmt(entry.price)+' · '+number.format(entry.count)+' priced listings')+'</title></circle><text class="value" x="'+
    x(i)+'" y="'+(y(entry.price)-11)+'" text-anchor="middle">'+fmt(entry.price)+'</text><text x="'+x(i)+
    '" y="193" text-anchor="middle">'+new Date(entry.date+"T00:00:00Z").toLocaleDateString("en-US",{month:"short",year:"numeric",timeZone:"UTC"})+'</text>').join("");
  const line='<polyline class="series" points="'+data.map((entry,i)=>x(i)+","+y(entry.price)).join(" ")+'"/>';
  return '<svg class="trend" viewBox="0 0 560 210" role="img" aria-label="'+escape(data.map(entry=>entry.date+' '+fmt(entry.price)).join(", "))+'">'+
    grid+line+points+'</svg><p class="trend-note">Median advertised rates by snapshot. The set of listings can change between snapshots.</p>';
}

function boroughTable(rows) {
  const data=boroughs.map(borough=>[borough,stats(rows.filter(row=>row[0]===borough))]);
  const key=state.boroughSort;
  data.sort(([nameA,a],[nameB,b])=>{
    if(key==="name") return nameA.localeCompare(nameB)*state.boroughDirection;
    if(a[key]==null||b[key]==null) return Number(a[key]==null)-Number(b[key]==null);
    return (a[key]-b[key])*state.boroughDirection||nameA.localeCompare(nameB);
  });
  const heading=(key,label)=>{
    const active=key===state.boroughSort;
    const sort=state.boroughDirection===1?"ascending":"descending";
    return '<th scope="col"'+(active?' aria-sort="'+sort+'"':'')+'><button class="sort-heading" type="button" data-borough-sort="'+key+'">'+
      label+'<span aria-hidden="true">'+(active?(sort==="ascending"?"↑":"↓"):"↕")+'</span></button></th>';
  };
  return '<div class="table-wrap"><table class="table sortable-table"><thead><tr>'+heading("name","Borough")+heading("count","Listings")+
    heading("mid","Median nightly")+'<th scope="col">Middle 50%</th></tr></thead><tbody>'+
    data.map(([borough,summary],index)=>'<tr style="--row-index:'+index+'"><td>'+borough+'</td><td>'+number.format(summary.count)+
      '</td><td>'+fmt(summary.mid)+'</td><td>'+(summary.count?fmt(summary.low)+'–'+fmt(summary.high):"—")+'</td></tr>').join("")+'</tbody></table></div>';
}

const chartPalette=["#8476ff","#ca86ff","#78bdfc","#a4a8ff","#e995d7"];

function historyPoints(borough,room) {
  return history.map(snapshot=>{
    const group=snapshot.groups.find(row=>row[0]===borough&&row[1]===room);
    return group?{date:snapshot.date,count:group[2],price:group[3]}:null;
  });
}

function sparkline(values, id) {
  const data=values.filter(value=>value!=null);
  if(data.length<2) return '<span class="muted">Insufficient history</span>';
  const min=Math.min(...data), max=Math.max(...data);
  const points=data.map((value,i)=>[7+i*146/(data.length-1),39-(max===min?.5:(value-min)/(max-min))*29]);
  const line=points.map(point=>point.join(",")).join(" ");
  return '<svg class="spark" viewBox="0 0 160 48" aria-hidden="true"><defs><linearGradient id="'+id+
    '" x2="0" y2="1"><stop stop-color="#9b6cff" stop-opacity=".52"/><stop offset="1" stop-color="#9b6cff" stop-opacity="0"/></linearGradient></defs>'+
    '<polygon points="7,46 '+line+' 153,46" fill="url(#'+id+')"/><polyline points="'+line+
    '" fill="none" stroke="#ab91ff" stroke-width="2"/>'+points.map(([x,y])=>'<circle cx="'+x+'" cy="'+y+'" r="2.6" fill="#d2bdff"/>').join("")+'</svg>';
}

function columns(items, unit) {
  const max=Math.max(1,...items.map(item=>item[1]));
  return '<div class="columns" role="list">'+items.map(([label,value])=>'<div class="column" role="listitem" title="'+
    escape(label+' · '+number.format(value)+' '+unit)+'"><strong>'+number.format(value)+'</strong><div class="column-track"><i style="--size:'+
    (value/max*100)+'%"></i></div><span>'+escape(label)+'</span></div>').join("")+'</div>';
}

function gauge(percentage) {
  return '<svg class="gauge" viewBox="0 0 136 81" role="img" aria-label="'+percentage+'% of snapshot records have usable prices"><path d="M16 69a52 52 0 0 1 104 0" fill="none" stroke="#282947" stroke-width="9" stroke-linecap="round"/>'+
    '<path d="M16 69a52 52 0 0 1 104 0" fill="none" stroke="#ac86ff" stroke-width="9" pathLength="100" stroke-dasharray="'+
    percentage+' 100" stroke-linecap="round"/><text x="68" y="63" text-anchor="middle">'+percentage+'%</text></svg>';
}

function mixDonut(rows) {
  if(!rows.length) return '<p class="empty-message">No priced listings match the filters.</p>';
  let offset=0;
  const groups=rooms.map((room,index)=>{
    const count=rows.filter(row=>row[2]===room).length;
    const share=count/rows.length;
    const group={room,count,share,offset,color:chartPalette[index]};
    offset+=share;
    return group;
  }).filter(group=>group.count);
  const rings=groups.map(({share,offset,color,room,count})=>'<circle cx="70" cy="70" r="50" fill="none" stroke="'+color+
    '" stroke-width="16" pathLength="100" stroke-dasharray="'+(share*100)+' 100" stroke-dashoffset="'+(-offset*100)+
    '" transform="rotate(-90 70 70)"><title>'+escape(room+" · "+number.format(count))+'</title></circle>').join("");
  return '<svg class="mix-donut" viewBox="0 0 140 140" role="img" aria-label="'+escape(groups.map(group=>group.room+" "+(group.share*100).toFixed(1)+"%").join(", "))+
    '"><circle cx="70" cy="70" r="50" fill="none" stroke="#303151" stroke-width="16"/>'+rings+
    '<text x="70" y="70" text-anchor="middle">'+number.format(rows.length)+'</text><text class="donut-label" x="70" y="88" text-anchor="middle">Listings</text></svg>'+
    '<ul class="mix-legend">'+groups.map(group=>'<li><i style="background:'+group.color+'"></i><span>'+escape(group.room)+
      '</span><strong>'+(group.share*100).toFixed(1)+'%</strong></li>').join("")+'</ul>';
}

function marketTrend() {
  const series=state.borough?
    (state.room?[{name:state.room,points:historyPoints(state.borough,state.room)}]:
      rooms.map(room=>({name:room,points:historyPoints(state.borough,room)}))):
    boroughs.map(borough=>({name:borough,points:historyPoints(borough,state.room)}));
  const drawable=series.filter(line=>line.points.some(Boolean));
  if(history.length<2 || !drawable.length) return '<p class="empty-message">Price history is unavailable for this selection.</p>';
  const prices=drawable.flatMap(line=>line.points.filter(Boolean).map(point=>point.price));
  const step=Math.max(5,Math.ceil((Math.max(...prices)-Math.min(...prices))/15)*5);
  const min=Math.max(0,Math.floor(Math.min(...prices)/step)*step-step);
  const max=Math.ceil(Math.max(...prices)/step)*step+step;
  const x=index=>66+index*454/(history.length-1);
  const y=price=>157-(price-min)*134/(max-min);
  const grid=Array.from({length:5},(_,i)=>min+i*(max-min)/4).map(value=>'<line x1="65" x2="520" y1="'+y(value)+'" y2="'+y(value)+
    '" class="gridline"/><text x="54" y="'+(y(value)+4)+'" text-anchor="end">'+fmt(value)+'</text>').join("");
  const labels=history.map((snapshot,i)=>'<line x1="'+x(i)+'" x2="'+x(i)+'" y1="23" y2="157" class="gridline"/><text x="'+x(i)+
    '" y="180" text-anchor="'+(i===0?'start':i===history.length-1?'end':'middle')+'">'+
    new Date(snapshot.date+"T00:00:00Z").toLocaleDateString("en-US",{month:"short",year:"numeric",timeZone:"UTC"})+'</text>').join("");
  const fills=drawable.map(({points},i)=>{
    if(!points.every(Boolean)) return "";
    const line=points.map((point,j)=>x(j)+","+y(point.price)).join(" ");
    return '<defs><linearGradient id="trend-fill-'+i+'" x2="0" y2="1"><stop stop-color="'+chartPalette[i]+
      '" stop-opacity=".2"/><stop offset="1" stop-color="'+chartPalette[i]+'" stop-opacity="0"/></linearGradient></defs>'+
      '<polygon points="'+x(0)+',157 '+line+' '+x(points.length-1)+',157" fill="url(#trend-fill-'+i+')"/>';
  }).join("");
  const lines=drawable.map(({name,points},i)=>{
    const color=chartPalette[i];
    let path="", previous=false;
    points.forEach((point,j)=>{
      if(point) path+=(previous?"L":"M")+x(j)+" "+y(point.price);
      previous=Boolean(point);
    });
    return '<path d="'+path+'" stroke="'+color+'" fill="none" stroke-width="2.3"/>'+
      points.map((point,j)=>point?'<circle cx="'+x(j)+'" cy="'+y(point.price)+'" r="3.4" fill="'+color+'"><title>'+
        escape(name+' · '+point.date+' · '+fmt(point.price)+' · '+number.format(point.count)+' listings')+'</title></circle>':"").join("");
  }).join("");
  return '<ul class="series-legend">'+drawable.map((line,i)=>'<li><i style="background:'+chartPalette[i]+'"></i>'+escape(line.name)+'</li>').join("")+
    '</ul><svg class="trend market-trend" viewBox="0 0 555 193" role="img" aria-label="Median nightly prices by snapshot">'+grid+labels+fills+lines+'</svg>'+
    '<p class="trend-note">March, June, and September snapshots. The mix of listings can change between dates.</p>';
}

function supplyMap(rows) {
  const counts=new Map();
  for(const row of rows) counts.set(areaOf(row),(counts.get(areaOf(row))||0)+1);
  const maximum=Math.max(1,...counts.values());
  return '<svg class="supply-map" viewBox="0 0 640 620" role="img" aria-label="Number of priced listings by NYC neighborhood">'+shapes.map(shape=>{
    const count=counts.get(shape.key)||0;
    const intensity=count?0.25+0.75*Math.sqrt(count/maximum):0.08;
    return '<path d="'+shape.path+'" style="fill-opacity:'+intensity+'"><title>'+escape(shape.key+' · '+number.format(count)+' listings')+'</title></path>';
  }).join("")+'</svg><a class="primary" href="#map">Open 3D map</a>';
}

function overview() {
  const rows=filtered();
  const summary=stats(rows);
  const timeline=historyPoints(state.borough,state.room);
  const boroughCounts=boroughs.map(borough=>[borough,rows.filter(row=>row[0]===borough).length]);
  const coverage=Math.round(market.rows.length/market.total*100);
  const kpi=(label,value,chart,footer)=>'<section class="metric kpi"><span>'+label+'</span><strong>'+value+'</strong>'+
    chart+'<small>'+footer+'</small></section>';
  const bins=[["Under $100",0,100],["$100–199",100,200],["$200–299",200,300],["$300–499",300,500],["$500+",500,Infinity]];
  return '<header class="dashboard-title"><div><h1>NYC Airbnb Market Explorer</h1><p>Listing supply, nightly prices, and neighborhood trends</p></div>'+
    '<p class="dash-date">Listing snapshot · '+escape(market.snapshot)+'</p></header>'+marketFilters()+
    '<div class="metrics">'+
    kpi("Priced listings",number.format(summary.count),sparkline(timeline.map(item=>item?.count),"listed-spark"),"Listings with usable prices")+
    kpi("Median nightly price",fmt(summary.mid),sparkline(timeline.map(item=>item?.price),"price-spark"),"Advertised rate in USD")+
    kpi("Neighborhoods",number.format(unique(rows.map(areaOf)).length),
      columns(boroughs.map(borough=>[borough,unique(rows.filter(row=>row[0]===borough).map(areaOf)).length]),"neighborhoods"),"Areas with priced listings")+
    kpi("Price data coverage","",gauge(coverage),number.format(market.rows.length)+' / '+number.format(market.total)+' snapshot records')+
    '</div><div class="analytics-major">'+panel("Nightly price trends",marketTrend())+panel("Room-type mix",mixDonut(rows))+'</div>'+
    '<div class="analytics-minor">'+panel("Borough scorecard",boroughTable(rows))+
    panel("Listing supply by borough",columns(boroughCounts,"listings"))+panel("Listings by neighborhood",supplyMap(rows))+'</div>'+
    '<div class="space">'+panel("Nightly price distribution",bars(bins.map(([name,low,high])=>[name,rows.filter(row=>row[3]>=low&&row[3]<high).length])))+'</div>';
}

function svgMap(summaries) {
  const clickable = Boolean(summaries);
  const paths = shapes.map(shape=>{
    const summary = summaries?.get(shape.key);
    const value=state.mapMetric==="price"?summary?.mid:summary?.count;
    const thresholds=state.mapMetric==="price"?[100,200,350]:[25,75,200];
    const color=mapColors[state.mapMetric][thresholds.filter(limit=>value>=limit).length];
    const fill=summary?.count?"rgb("+color.join(",")+")":"#b4c3ca";
    const attrs = clickable ? ' data-area="'+escape(shape.key)+'" tabindex="0" role="button" aria-label="'+
      escape(shape.key+', '+(summary?.count?fmt(summary.mid)+' median':'no priced listings'))+'" fill="'+fill+'" class="'+
      (shape.key===state.mapArea?'selected':'')+'"' : "";
    return '<path d="'+shape.path+'"'+attrs+'>'+(clickable?'<title>'+escape(shape.key)+'</title>':'')+'</path>';
  }).join("");
  return '<svg viewBox="0 0 640 620" '+(clickable?'aria-label="Interactive NYC neighborhood map"':'aria-hidden="true"')+'>'+paths+'</svg>';
}

function mapSelection() {
  const selection=mapSummaries.get(state.mapArea);
  if(!state.mapArea) return '<h2>Neighborhood details</h2><p>Select a neighborhood on the map or from the list.</p>';
  return '<h2>'+escape(state.mapArea)+'</h2>'+(selection?
    '<p><strong class="market-figure">'+fmt(selection.mid)+'</strong>Median advertised nightly price</p><p>'+
    number.format(selection.count)+' priced listings</p><p>Middle 50% · '+fmt(selection.low)+' to '+fmt(selection.high)+'</p>':
    '<p>No priced listings match the selected filters.</p>');
}

function listingDetails() {
  const row=mapListings.find(listing=>listing[5]===state.listingId);
  if(!row) return '<h2>Listing details</h2><p class="muted">Select a pin or a listing below to see its snapshot price.</p>';
  const [borough,area,room,price,guests,id,title]=row;
  return '<h2>'+escape(title || "Airbnb listing")+'</h2><p class="muted">'+escape(areaKey(borough,area))+
    '</p><p><strong class="market-figure">'+listingMoney.format(price)+'</strong>Advertised per night</p><p>'+escape(room)+
    ' · '+number.format(guests)+' guests</p><a class="primary" target="_blank" rel="noopener noreferrer" href="https://www.airbnb.com/rooms/'+
    encodeURIComponent(id)+'">Open Airbnb listing</a>';
}

function sortedListingItems() {
  const center=stats(mapListings).mid;
  const sort=state.listingSort;
  const results=[...mapListings].sort((a,b)=>sort==="low"?a[3]-b[3]:sort==="high"?b[3]-a[3]:
    Math.abs(a[3]-center)-Math.abs(b[3]-center)).slice(0,8);
  return results.map((row,index)=>'<li style="--row-index:'+index+'"><button type="button" data-listing="'+escape(row[5])+
    '"><span>'+escape(row[6]||"Airbnb listing")+'</span><strong>'+fmt(row[3])+'</strong></button></li>').join("");
}

function listingResults() {
  if(!mapListings.length) return '<p class="empty-message">No priced listings with coordinates match these filters.</p>';
  return '<div class="filters listing-sort-controls">'+select("Sort listings","listingSort",
    [["median","Closest to median"],["low","Lowest price"],["high","Highest price"]])+'</div>'+
    '<p class="muted space">'+number.format(mapListings.length)+' mapped listings · showing up to eight. Map locations are approximate.</p>'+
    '<ul class="listing-results">'+sortedListingItems()+'</ul>';
}

function neighborhoodMap() {
  const rows=filtered();
  mapListings=rows.filter(row=>row[7]!=null&&row[8]!=null&&(!state.mapArea||areaOf(row)===state.mapArea));
  const showingListings=state.mapMode==="listings";
  const grouped=new Map();
  for(const row of rows) {
    const key=areaOf(row);
    if(!grouped.has(key)) grouped.set(key,[]);
    grouped.get(key).push(row);
  }
  mapSummaries=new Map([...grouped].map(([key,rows])=>[key,stats(rows)]));
  const field=state.mapMetric==="price"?"mid":"count";
  const ranked=[...mapSummaries].sort((a,b)=>b[1][field]-a[1][field]).slice(0,6);
  const priceLegend=["Under $100","$100–199","$200–349","$350+"];
  const supplyLegend=["Under 25","25–74","75–199","200+"];
  const legend=(field==="mid"?priceLegend:supplyLegend).map((label,i)=>'<span><i style="background:rgb('+
    mapColors[state.mapMetric][i].join(",")+')"></i>'+label+'</span>').join("");
  const sceneNames={
    midtown:"Midtown Manhattan",downtown:"Lower Manhattan",brooklyn:"Williamsburg",astoria:"Astoria",bronx:"South Bronx",staten:"St. George"
  };
  const sceneLabel=state.mapArea || (showingListings?sceneNames[state.scene]:"New York City");
  return '<header class="map-title"><h1>New York City in 3D</h1><p class="map-date">Listing snapshot · '+escape(market.snapshot)+'</p></header>'+
    '<div class="glass map-toolbar"><div class="filters">'+
    select("Jump to area","scene",Object.entries(sceneNames))+
    select("Find neighborhood","mapArea",withAll(unique([...areas,...shapes.map(shape=>shape.key)]),"All neighborhoods"))+
    select("Borough","borough",withAll(boroughs,"All boroughs"))+
    select("Room type","room",withAll(rooms,"All room types"))+
    select("Map layer","mapMode",[["listings","Airbnb listings"],["neighborhoods","Neighborhoods"]])+
    select("Listing dots","pins",[["show","Show"],["hide","Hide"]])+
    (showingListings?"":select("Map metric","mapMetric",[["price","Median nightly price"],["supply","Priced listings"]]))+
    select("Map view","dimensions",options(["3D","2D"]))+'</div></div>'+
    '<section class="map-stage" id="map-stage" aria-label="Map canvas"><div class="fallback-map">'+svgMap(mapSummaries)+
    '</div><div id="map-webgl" aria-label="Interactive NYC map" hidden></div><div class="glass map-overlay-label" id="map-overlay-label">'+
    escape(sceneLabel)+'</div><div class="camera-controls" aria-label="Map controls">'+
    (state.dimensions==="3D"?'<div class="camera-group" role="group" aria-label="View angle">'+
      '<button type="button" data-camera-preset="top" aria-pressed="false">Top</button>'+
      '<button type="button" data-camera-preset="side" aria-pressed="false">Side</button>'+
      '<button type="button" data-camera-preset="perspective" aria-pressed="false">3D</button></div>'+
      '<div class="camera-group" role="group" aria-label="Rotation">'+
      '<button type="button" data-rotate="-25" aria-label="Rotate left" title="Rotate left">↶</button>'+
      '<button type="button" data-rotate="25" aria-label="Rotate right" title="Rotate right">↷</button>'+
      '<button type="button" data-orbit-map aria-pressed="false">360° orbit</button></div>':'')+
    '<button type="button" data-reset-map>Reset</button><button type="button" data-expand-map aria-pressed="false">Full screen</button></div></section>'+
    '<div class="map-meta"><div class="legend" id="listing-price-legend"'+(state.pins==="show"?"":" hidden")+'>'+listingPriceLegend()+'</div>'+
    (showingListings?"":'<div class="legend"><span class="legend-heading">Neighborhood '+(field==="mid"?"median":"supply")+'</span>'+
      legend+'<span><i style="background:#f3a948"></i>Selected area</span><span><i style="background:#b4c3ca"></i>No priced listings</span></div>')+
    (state.dimensions==="3D"?'<p class="map-status" id="building-status" role="status">Loading building footprints…</p>':'')+
    '<p class="map-status map-credit"><a href="https://www.usgs.gov/the-national-map-data-delivery">USGS basemap</a>'+
    '<a href="https://openfreemap.org/">OpenFreeMap</a><a href="https://openmaptiles.org/">© OpenMapTiles</a><a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a></p>'+
    '<p class="map-status" id="map-availability" hidden>Street tiles are temporarily unavailable. Listings remain available below.</p></div>'+
    '<div class="map-results"><section class="panel map-selection" id="map-selection">'+((showingListings||state.listingId)?listingDetails():mapSelection())+'</section>'+
    (showingListings?panel("Browse listings",listingResults()):
      panel(field==="mid"?"Highest median prices":"Most priced listings",ranked.length?
        '<ol class="leaderboard">'+ranked.map(([area,s])=>'<li><button type="button" data-area="'+escape(area)+'">'+escape(area)+' · '+
          (field==="mid"?fmt(s.mid):number.format(s.count))+'</button></li>').join("")+'</ol>':
        '<p class="empty-message">No priced listings match the filters.</p>'))+'</div>';
}

function comparison() {
  const firstBorough=state.left.split(" · ")[0];
  const reference=stats(market.rows.filter(row=>areaOf(row)===state.left&&row[2]===state.compareRoom));
  const assumed=Number(state.scenarioRate)/100;
  const bookedNights=30*assumed;
  const scenario=reference.count?'<div class="filters">'+
    select("Assumed occupancy","scenarioRate",["25","50","75","100"].map(value=>[value,value+"%"]))+'</div>'+
    '<p class="space"><strong>'+fmt(reference.mid*bookedNights)+'</strong> illustrative gross room revenue for 30 days at '+
    fmt(reference.mid)+'/night and '+Number(bookedNights.toFixed(1))+' assumed booked nights.</p>'+
    '<p class="trend-note">Scenario for '+escape(state.left)+'. Occupancy is an input. Gross revenue excludes fees, taxes, and expenses.</p>':
    '<p class="empty-message">Choose a first neighborhood with priced listings to model a scenario.</p>';
  const summaries=[state.left,state.right].map(area=>[area,stats(market.rows.filter(row=>areaOf(row)===area&&row[2]===state.compareRoom))]);
  return hero("Prices and earnings","Compare advertised rates and model a gross revenue scenario using your own occupancy assumption.")+
    '<section class="panel filters">'+select("First neighborhood","left",options(areas))+select("Second neighborhood","right",options(areas))+
    select("Room type","compareRoom",roomChoices())+'</section><div class="grid space">'+summaries.map(([area,s])=>
      panel(escape(area),s.count?'<p><strong>'+fmt(s.mid)+'</strong> median nightly price</p><p>Middle 50% · '+fmt(s.low)+' to '+fmt(s.high)+
        '</p><p>'+number.format(s.count)+' priced listings'+(s.count<8?' · small sample':'')+'</p>':'<p>No priced listings for this selection.</p>')).join("")+
    '</div><div class="grid space">'+panel("Median nightly price",bars(summaries.map(([area,s])=>[area,s.mid]),money))+
    panel("Price trend · "+escape(firstBorough),trendChart(firstBorough,state.compareRoom))+panel("Illustrative earnings",scenario)+'</div>';
}

function estimate() {
  const local=market.rows.filter(row=>areaOf(row)===state.area&&row[2]===state.estimateRoom);
  const capacity=local.filter(row=>row[4]===Number(state.guests));
  const baseline=stats(local);
  const evaluation=market.evaluation;
  const useCapacity=evaluation.candidate<evaluation.baseline&&capacity.length>=8;
  const estimate=useCapacity?stats(capacity):baseline;
  const result=estimate.count?'<div class="metrics">'+metric("Estimated price",fmt(estimate.mid))+metric("Local median",fmt(baseline.mid))+
    metric("Comparable listings",number.format(estimate.count))+metric("Comparable price range",fmt(estimate.low)+'–'+fmt(estimate.high))+
    '</div><p class="muted">'+(useCapacity?'Based on listings with the selected guest capacity.':'Based on neighborhood and room type. The capacity estimate needs at least eight matches and must improve evaluation error.')+
    (estimate.count<8?' This comparison has a small sample.':'')+' The range covers the middle 50% of comparable prices.</p>':
    '<p class="panel space">No comparable listings match this neighborhood and room type.</p>';
  const guestCounts=unique(market.rows.map(row=>row[4])).sort((a,b)=>a-b).map(count=>[String(count),String(count)]);
  return hero("Nightly price estimator","Benchmark an advertised nightly price against similar listings.")+
    '<section class="panel filters">'+select("Neighborhood","area",options(areas))+select("Room type","estimateRoom",roomChoices())+
    select("Guest capacity","guests",guestCounts)+'</section>'+result+
    panel("How the estimator performed",'<p>We held out '+number.format(evaluation.test)+' listings by host. Average absolute error was <strong>'+
      fmt(evaluation.baseline)+'</strong> for the neighborhood and room-type median and <strong>'+fmt(evaluation.candidate)+
      '</strong> when guest capacity was added. Estimates describe advertised prices in the source snapshot.</p>');
}

function projectOverview() {
  const neighborhoods=[
    {name:"Astoria",key:"Queens · Astoria"},
    {name:"Williamsburg",key:"Brooklyn · Williamsburg"},
  ];
  const groups=neighborhoods.map(neighborhood=>({
    ...neighborhood,
    rows:market.rows.filter(row=>areaOf(row)===neighborhood.key&&row[2]==="Entire home/apt"),
  }));
  const guestOptions=unique(groups.flatMap(group=>group.rows.map(row=>row[4]))).sort((a,b)=>a-b)
    .map(count=>[String(count),number.format(count)+(count===1?" guest":" guests")]);
  const summaries=groups.map(group=>({
    name:group.name,
    ...stats(group.rows.filter(row=>!state.exampleGuests||row[4]===Number(state.exampleGuests))),
  }));
  const [astoria,williamsburg]=summaries;
  const table=summaries.map(summary=>'<tr><td>'+summary.name+'</td><td>'+number.format(summary.count)+'</td><td>'+
    (summary.count?listingMoney.format(summary.mid):"—")+'</td><td>'+(summary.count?
      listingMoney.format(summary.low)+' to '+listingMoney.format(summary.high):"—")+'</td></tr>').join("");
  const bothHavePrices=astoria.count&&williamsburg.count;
  const difference=williamsburg.mid-astoria.mid;
  const explanation=bothHavePrices?(difference===0?
    'Both neighborhoods have the same median for this selection.':
    (difference>0?"Williamsburg":"Astoria")+' has a median '+listingMoney.format(Math.abs(difference))+
      ' higher in this selection. '+
      (Math.max(astoria.low,williamsburg.low)<=Math.min(astoria.high,williamsburg.high)?
        'The middle price ranges overlap, so listings in either neighborhood can have similar asking prices.':
        'The middle price ranges do not overlap in this sample.')):
    'Both neighborhoods need priced listings for a median comparison.';
  const weakSample=summaries.some(summary=>summary.count>0&&summary.count<8);
  const evaluation=market.evaluation;
  const errorImprovement=evaluation.baseline-evaluation.candidate;
  return '<header class="hero"><h1>Project Overview</h1><p>Using NYC listing data to benchmark an advertised nightly price.</p></header>'+
    '<div class="grid">'+
    panel("The decision",'<p>A host preparing a new listing needs a starting nightly price. A citywide average mixes different neighborhoods and room types. This app narrows the comparison to listings a guest might reasonably consider alongside the host’s property.</p>')+
    panel("What the app does",'<p>Use the <a href="#overview">market dashboard</a> to see how supply and prices vary, the <a href="#map">3D map</a> to inspect individual listings, <a href="#compare">Pricing</a> to compare areas, and the <a href="#estimate">Estimator</a> to check a benchmark for a specific guest capacity.</p>')+
    '</div><div class="space">'+panel("Worked example · Astoria vs. Williamsburg",
      '<p>Say you’re listing an entire apartment in Astoria and want to know whether Williamsburg is a useful comparison. Start with entire homes and apartments in the '+escape(market.snapshot)+' snapshot, then narrow the comparison by guest capacity.</p>'+
      '<div class="filters example-filter">'+select("Guest capacity","exampleGuests",[["","Any capacity"],...guestOptions])+'</div>'+
      '<div class="table-wrap space"><table class="table"><thead><tr><th scope="col">Neighborhood</th><th scope="col">Priced listings</th>'+
      '<th scope="col">Median nightly price</th><th scope="col">Middle 50% of prices</th></tr></thead><tbody>'+table+'</tbody></table></div>'+
      '<div class="project-reading space" aria-live="polite"><p><strong>What the comparison shows</strong> '+explanation+'</p>'+
      (weakSample?'<p class="muted">At least one neighborhood has fewer than eight comparables. Treat that figure as a small-sample benchmark.</p>':'')+'</div>'+
      '<ol class="project-steps"><li><strong>Start with the local median.</strong> Use Astoria as the first benchmark for an Astoria listing.</li>'+
      '<li><strong>Check the price range and sample size.</strong> The middle 50% excludes the lowest and highest quarters. Changing the guest count can shift the median and leave fewer listings to compare.</li>'+
      '<li><strong>Inspect comparable listings.</strong> Check a few listings on the map for differences in amenities and condition before deciding what rate to try.</li></ol>')+
    '</div><div class="grid space">'+
    panel("From raw data to dashboard",'<p>We started with '+number.format(market.total)+' Inside Airbnb records in the main snapshot and retained '+number.format(market.rows.length)+
      ' listings with usable prices and required fields. The pipeline removes duplicate listing IDs and checks prices, capacity, and neighborhood. The map also requires usable coordinates.</p>'+
      '<p>The dashboard groups cleaned listings by borough, neighborhood, and room type. Price trends compare separately cleaned snapshots, which can contain different sets of listings.</p>')+
    panel("How the estimator was tested",'<p>The baseline uses the median for a neighborhood and room type. The candidate also matches on guest capacity when at least eight comparable listings are available.</p>'+
      '<p>We held out '+number.format(evaluation.test)+' listings and kept each host entirely in training or testing. Average absolute error was <strong>'+
      listingMoney.format(evaluation.baseline)+'</strong> for the baseline and <strong>'+listingMoney.format(evaluation.candidate)+'</strong> for the capacity model.'+
      (errorImprovement>0?' That’s a '+listingMoney.format(errorImprovement)+' improvement per night on average.':'')+'</p>')+
    panel("How to interpret the results",'<p>The estimator predicts advertised nightly prices. Use it as a starting benchmark alongside the listing count and price range. The test error shows that individual listings can differ substantially from the estimate.</p>'+
      '<p>Finding the price that maximizes bookings or revenue would require booking, occupancy, and transaction data.</p>')+'</div>';
}

function developer() {
  const profiles=[
    ["Gmail","gmail","mailto:gurupadayyaodeyar@gmail.com"],
    ["LinkedIn","linkedin","https://www.linkedin.com/in/gurupadayya-odeyar-461732404/"],
    ["GitHub","github","https://github.com/GURUPADAYYAODEYAR"],
  ];
  const links=profiles.map(([name,icon,url])=>'<a class="profile-logo '+icon+'" href="'+url+'" aria-label="'+name+'" title="'+name+'">'+
    '<span aria-hidden="true" style="--profile-icon:url(logos/'+icon+'.svg)"></span></a>').join("");
  return hero("Developer profile","Meet the developer behind the NYC Airbnb Market Explorer.")+
    '<section class="panel profile"><h2>Gurupadayya Odeyar</h2><p>I built this project to help hosts explore NYC listing prices and compare similar properties before setting a nightly rate.</p>'+
    '<div class="links">'+links+'</div></section>';
}

const pages={overview,map:neighborhoodMap,compare:comparison,estimate,project:projectOverview,developer};

function render(focusSelector) {
  closeFilterMenu();
  const requested=location.hash.slice(1);
  const route=Object.hasOwn(pages,requested)?requested:"overview";
  document.querySelectorAll("nav a").forEach(link=>{
    if(link.hash==="#"+route) link.setAttribute("aria-current","page");
    else link.removeAttribute("aria-current");
  });
  closeMap();
  delete document.body.dataset.mapExpanded;
  const reason=document.body.dataset.page===route?"filter":"route";
  document.body.dataset.page=route;
  content.innerHTML=pages[route]();
  enhanceFilters(content);
  prepareMotion(content,reason,route);
  if(route==="map") mountMap();
  if(focusSelector) {
    const target=[...content.querySelectorAll(focusSelector[0])]
      .find(element=>element.dataset[focusSelector[1]]===focusSelector[2]);
    const visualTrigger=target?.hidden?target.parentElement.querySelector(".filter-trigger"):target;
    visualTrigger?.focus({preventScroll:true});
  }
}

function neighborhoodCenter(key) {
  const near=market.rows.find(row=>areaOf(row)===key&&row[7]!=null&&row[8]!=null);
  return near?[near[8],near[7]]:shapes.find(shape=>shape.key===key)?.center;
}

function featureArea(feature) {
  return areaKey(feature.properties.neighbourhood_group,feature.properties.neighbourhood);
}

function buildShapes(features) {
  const polygons = feature => feature.geometry.type==="Polygon"?[feature.geometry.coordinates]:feature.geometry.coordinates;
  const points=features.flatMap(feature=>polygons(feature).flat(2));
  const bounds=points.reduce(([west,east,south,north],[lon,lat])=>
    [Math.min(west,lon),Math.max(east,lon),Math.min(south,lat),Math.max(north,lat)],[Infinity,-Infinity,Infinity,-Infinity]);
  const [west,east,south,north]=bounds;
  const ratio=Math.cos((north+south)/2*Math.PI/180);
  const scale=Math.min(600/((east-west)*ratio),580/(north-south));
  const xOffset=(640-(east-west)*ratio*scale)/2;
  const yOffset=(620-(north-south)*scale)/2;
  return features.map(feature=>({
    key:featureArea(feature),
    center:polygons(feature).reduce((largest,polygon)=>polygon[0].length>largest.length?polygon[0]:largest,[])
      .reduce(([x,y],point,_,ring)=>[x+point[0]/ring.length,y+point[1]/ring.length],[0,0]),
    path:polygons(feature).flatMap(polygon=>polygon.map(ring=>ring.map(([lon,lat],i)=>
      (i?"L":"M")+((lon-west)*ratio*scale+xOffset).toFixed(1)+","+((north-lat)*scale+yOffset).toFixed(1)).join("")+"Z")).join("")
  }));
}

async function load(path) {
  const response=await fetch(path);
  if(!response.ok) throw new Error("Could not load "+path);
  return response.json();
}

function pickArea(event) {
  if(event.type==="keydown" && !["Enter"," "].includes(event.key)) return;
  const target=event.target.closest("[data-area]");
  if(!target) return;
  event.preventDefault();
  if(state.mapMode==="listings") {
    state.mapArea=target.dataset.area;
    state.listingId="";
    render();
  } else showMapSelection(target.dataset.area);
}

Promise.all([load("market.json"),load("neighborhoods.json"),load("history.json")]).then(([data, boundaries, trends])=>{
  market=data;
  history=trends.filter(snapshot=>snapshot.date<=market.snapshot);
  mapFeatures=boundaries.features.filter(feature=>["Polygon","MultiPolygon"].includes(feature.geometry?.type));
  shapes=buildShapes(mapFeatures);
  rooms=unique(market.rows.map(row=>row[2]));
  boroughs=unique(market.rows.map(row=>row[0]));
  areas=unique(market.rows.map(areaOf));
  for(const key of ["left","right","area"]) if(!areas.includes(state[key])) state[key]=areas[0];
  for(const key of ["compareRoom","estimateRoom"]) if(!rooms.includes(state[key])) state[key]=rooms[0];
  if (!market.rows.some(row=>String(row[4])===state.guests)) state.guests=String(market.rows[0][4]);
  content.addEventListener("change",event=>{
    const key=event.target.dataset.key;
    if (!key) return;
    if(key==="listingSort") {
      state.listingSort=event.target.value;
      content.dataset.motion="sort";
      const list=content.querySelector(".listing-results");
      moveSortedItems(list,"li",item=>item.firstElementChild.dataset.listing,()=>{
        list.innerHTML=sortedListingItems();
        return list;
      });
      return;
    }
    if(key==="pins") {
      state.pins=event.target.value;
      document.querySelector("#listing-price-legend").hidden=state.pins!=="show";
      mapView?.setProps({layers:marketMapLayers()});
      pulseUpdate(document.querySelector("#map-overlay-label"));
      return;
    }
    if(key==="scene") {
      state.scene=event.target.value;
      state.mapArea="";
      state.listingId="";
      currentCamera={...mapCamera,...sceneCameras[state.scene],pitch:state.dimensions==="3D"?mapCamera.pitch:0,
        bearing:state.dimensions==="3D"?mapCamera.bearing:0};
      render(["select","key",key]);
      return;
    }
    if(key==="mapMode" && event.target.value==="neighborhoods" && !state.mapArea) {
      currentCamera={...currentCamera,...overviewCamera};
    }
    if(key==="mapMode" && event.target.value==="listings" && !state.mapArea) {
      currentCamera={...currentCamera,...sceneCameras[state.scene]};
    }
    if(key==="mapArea") {
      state.listingId="";
      const center=neighborhoodCenter(event.target.value);
      if(center) currentCamera={...currentCamera,longitude:center[0],latitude:center[1],zoom:14};
    }
    if(key==="dimensions") currentCamera={...currentCamera,pitch:event.target.value==="3D"?mapCamera.pitch:0,bearing:event.target.value==="3D"?mapCamera.bearing:0};
    state[key]=event.target.value;
    render(["select","key",key]);
  });
  content.addEventListener("click",event=>{
    const sort=event.target.closest("[data-borough-sort]");
    if(sort) {
      const key=sort.dataset.boroughSort;
      state.boroughDirection=state.boroughSort===key?-state.boroughDirection:(key==="name"?1:-1);
      state.boroughSort=key;
      content.dataset.motion="sort";
      const wrapper=sort.closest(".table-wrap");
      moveSortedItems(wrapper,"tbody tr",row=>row.cells[0].textContent,()=>{
        wrapper.outerHTML=boroughTable(filtered());
        return content.querySelector(".sortable-table");
      });
      content.querySelector('[data-borough-sort="'+key+'"]')?.focus({preventScroll:true});
      return;
    }
    const listing=event.target.closest("[data-listing]");
    const rotation=event.target.closest("[data-rotate]");
    const preset=event.target.closest("[data-camera-preset]");
    if(preset) setCameraPreset(preset.dataset.cameraPreset);
    else if(event.target.closest("[data-orbit-map]")) toggleMapOrbit();
    else if(rotation) rotateMap(Number(rotation.dataset.rotate));
    else if(listing) showListing(listing.dataset.listing,true);
    else if(event.target.closest("[data-reset-map]")) resetMap();
    else if(event.target.closest("[data-expand-map]")) toggleMapFullscreen();
    else pickArea(event);
  });
  content.addEventListener("keydown",pickArea);
  document.addEventListener("keydown",event=>{
    if(event.key!=="Escape") return;
    if(orbitFrame!==undefined) stopMapOrbit();
    else if(document.body.dataset.mapExpanded==="true") toggleMapFullscreen();
  });
  window.addEventListener("hashchange",()=>{
    render();
    window.scrollTo(0,0);
  });
  render();
}).catch(error=>{
  console.error(error);
  content.innerHTML='<p class="panel" role="alert">The market dataset could not load. Serve this project through its local HTTP server and refresh the page.</p>';
});
