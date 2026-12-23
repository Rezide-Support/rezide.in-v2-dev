import { AccountSidebar } from "@/features/account/account-sidebar";
import type { Session } from "@/types/models";
import { PropertyInfoTabs } from "./property-info-tabs";
import { toProperty } from "@/services/property-mapper";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ListingLocality } from "./listing-locality";
import type { Property } from "@/types/models";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Building2, Images, LayoutGrid } from "lucide-react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MediaGallery, Viewer } from "./media-gallery";
import { useSessionStore } from "@/stores/session";
import { BackendAmenityTile } from "./amenity-list";

const push = vi.fn();
const navigation = vi.hoisted(() => ({ pathname: "/properties/test" }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }), usePathname: () => navigation.pathname }));
const carousels = vi.hoisted(() => {
  const create = (options: { loop: boolean; align?: string }) => {
    const events = new Map<string, Set<() => void>>();
    let selected = 0;
    const api = {
      count: 0, options,
      selectedScrollSnap: () => selected,
      canScrollPrev: () => selected > 0,
      canScrollNext: () => selected < api.count - 1,
      on: vi.fn((event: string, callback: () => void) => { if (!events.has(event)) events.set(event, new Set()); events.get(event)!.add(callback); return api; }),
      off: vi.fn((event: string, callback: () => void) => { events.get(event)?.delete(callback); return api; }),
      scrollTo: vi.fn((index: number) => { selected = Math.max(0, Math.min(index, api.count - 1)); events.get("select")?.forEach(callback => callback()); }),
      scrollPrev: vi.fn(() => api.scrollTo(selected - 1)),
      scrollNext: vi.fn(() => api.scrollTo(selected + 1)),
    };
    return api;
  };
  return { create, main: [] as ReturnType<typeof create>[], thumbs: [] as ReturnType<typeof create>[] };
});
vi.mock("embla-carousel-react", async () => {
  const { useState, useCallback } = await import("react");
  return { default: function useMockEmbla(options: { loop: boolean; align?: string }) {
    const [api] = useState(() => { const api = carousels.create(options); (options.align ? carousels.thumbs : carousels.main).push(api); return api; });
    const ref = useCallback((node: HTMLElement | null) => { if (node) api.count = node.firstElementChild?.children.length ?? 0; }, [api]);
    return [ref, api];
  } };
});
beforeEach(() => { carousels.main.length = 0; carousels.thumbs.length = 0; });
afterEach(() => { vi.restoreAllMocks(); useSessionStore.setState({ session: null }); push.mockReset(); });

it("uses the original amenity filename and retains its label after an icon request fails", () => {
  const { container } = render(<BackendAmenityTile name="Gas Leak Detector" />);
  const icon = container.querySelector("img")!;
  expect(icon).toHaveAttribute("src", "https://api.rezide.in/v1/admin/repository/amenities/icon/Gas%20Leak%20Detector.svg");
  expect(icon).toHaveAttribute("width", "32");
  expect(icon).toHaveAttribute("height", "32");
  fireEvent.error(icon);
  expect(icon).toHaveAttribute("src", "/images/amenity-fallback.svg");
  fireEvent.error(icon);
  expect(icon).toHaveAttribute("src", "/images/amenity-fallback.svg");
  expect(screen.getByText("Gas Leak Detector")).toBeInTheDocument();
});

describe("MediaGallery photo labels", () => {
  it("keeps captions and the counter aligned after a swipe and thumbnail selection", async () => {
    const user = userEvent.setup();
    render(<MediaGallery title="Apartment" overlay={<button>Shortlist</button>} tabs={[{ value: "photos", label: "Photos", icon: Images, images: [], slides: [{ url: "/kitchen.jpg", label: "Kitchen" }, { url: "/bedroom.jpg", label: "Bedroom" }], empty: "" }, { value: "plans", label: "Plans", icon: LayoutGrid, images: [], empty: "" }]} />);
    expect(screen.queryByRole("tab", { name: "Plans" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Shortlist" })).toBeInTheDocument();
    const gallery = screen.getByRole("region", { name: "Apartment: photos" });
    expect(within(gallery).getByRole("button", { name: "Previous slide" })).toBeDisabled();
    expect(within(gallery).getByRole("button", { name: "Next slide" })).toBeEnabled();
    act(() => carousels.main[0].scrollTo(1));
    expect(screen.getByText("2/2")).toBeInTheDocument();
    expect(within(gallery).getByRole("button", { name: "Next slide" })).toBeDisabled();
    expect(within(gallery).getByRole("button", { name: "Previous slide" })).toBeEnabled();
    fireEvent.keyDown(gallery, { key: "ArrowRight" });
    expect(screen.getByText("2/2")).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "2 of 2" })).toHaveTextContent("Bedroom");
    await user.click(screen.getByRole("button", { name: "Show photo 1 of 2" }));
    expect(screen.getByText("1/2")).toBeInTheDocument();
    expect(within(gallery).getByRole("button", { name: "Previous slide" })).toBeDisabled();
    expect(screen.getByRole("group", { name: "1 of 2" })).toHaveTextContent("Kitchen");
  });
  it("shows touch screens arrows on project cards only, not on the detail gallery (as rezide.in)", () => {
    const touch = "[@media(hover:none)]:opacity-100";
    const { unmount } = render(<MediaGallery title="Apartment" tabs={[{ value: "photos", label: "Photos", icon: Images, images: ["/a.jpg", "/b.jpg"], empty: "" }]} />);
    for (const name of ["Apartment: photos", "Apartment: photos thumbnails"])
      for (const arrow of within(screen.getByRole("region", { name })).getAllByRole("button", { name: /^(Previous|Next) slide$/ }))
        expect(arrow).not.toHaveClass(touch);
    unmount();
    render(<Viewer images={["/a.jpg", "/b.jpg"]} label="Card" cardHref="/projects/card" />);
    for (const arrow of screen.getAllByRole("button", { name: /^(Previous|Next) slide$/ })) expect(arrow).toHaveClass(touch);
  });
  it("scrolls thumbnails independently, synchronizes selection, and removes listeners", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<MediaGallery title="Apartment" tabs={[{ value: "photos", label: "Photos", icon: Images, images: Array.from({ length: 6 }, (_, i) => "/photo-" + i + ".jpg"), empty: "" }]} />);
    const main = carousels.main[0];
    const thumb = carousels.thumbs[0];
    const strip = screen.getByRole("region", { name: "Apartment: photos thumbnails" });
    expect(strip).toHaveClass("max-lg:hidden");
    expect(main.options).toEqual({ loop: false });
    expect(thumb.options).toEqual({ loop: false, align: "start", containScroll: "keepSnaps" });
    await user.click(within(strip).getByRole("button", { name: "Next slide" }));
    expect(main.selectedScrollSnap()).toBe(0);
    expect(thumb.scrollNext).toHaveBeenCalled();
    expect(screen.getByText("1/6")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Show photo 4 of 6" }));
    expect(main.scrollTo).toHaveBeenCalledWith(3);
    expect(thumb.scrollTo).toHaveBeenLastCalledWith(3);
    expect(screen.getByText("4/6")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Show photo 4 of 6" })).toHaveAttribute("aria-current", "true");
    fireEvent.keyDown(strip, { key: "ArrowRight" });
    expect(thumb.selectedScrollSnap()).toBe(4);
    expect(main.selectedScrollSnap()).toBe(3);
    unmount();
    expect(main.off).toHaveBeenCalledWith("select", expect.any(Function));
    expect(thumb.off).toHaveBeenCalledWith("reInit", expect.any(Function));
  });
  it("shows each tab's photo labels when switching galleries", async () => {
    const user = userEvent.setup();
    render(
      <MediaGallery
        title="Apartment"
        tabs={[
          {
            value: "photos",
            label: "Photos",
            icon: Images,
            images: [],
            slides: [{ url: "/photo.jpg", label: "Living Room" }],
            empty: "",
          },
          {
            value: "complex",
            label: "Complex",
            icon: Building2,
            images: ["/exterior.jpg"],
            slides: [{ url: "/exterior.jpg", label: "Exterior" }],
            empty: "",
          },
          {
            value: "plans",
            label: "Plans",
            icon: LayoutGrid,
            images: ["/plan.jpg"],
            slides: [{ url: "/plan.jpg", label: "Unit Plan" }],
            empty: "",
          },
        ]}
      />,
    );

    expect(screen.getByText("Living Room")).toBeVisible();
    await user.click(screen.getByRole("tab", { name: "Complex" }));
    expect(screen.getByText("Exterior")).toBeVisible();
    await user.click(screen.getByRole("tab", { name: "Plans" }));
    expect(screen.getByText("Unit Plan")).toBeVisible();
  });

  it("falls back to the image list when a tab has no labeled slides", () => {
    render(
      <MediaGallery
        title="Apartment"
        tabs={[
          {
            value: "complex",
            label: "Complex",
            icon: Building2,
            images: ["/exterior.jpg"],
            slides: [],
            empty: "",
          },
        ]}
      />,
    );

    expect(screen.getByRole("region", { name: "Apartment: complex" })).toBeInTheDocument();
  });
});

vi.mock("./locality-map", () => ({ LocalityMap: () => <div data-testid="marker-map">Marker map</div> }));

describe("Listing locality", () => {
 const property = {projectId:"67f0e8445817e6ef8d80f822",projectLocality:{name:"Lalbaug",coords:[19.12,72.91]}} as Property;
 // The section loads once it is near the screen (PERF-37). By default these tests see it on screen at once;
 // `hidden` keeps it off screen until `reveal()` is called.
 const original = globalThis.IntersectionObserver;
 let hidden = false;
 let reveal: (() => void) | undefined;
 beforeEach(() => {
  hidden = false;
  reveal = undefined;
  globalThis.IntersectionObserver = class {
   constructor(private callback: IntersectionObserverCallback) {}
   observe() {
    const show = () => this.callback([{ isIntersecting: true } as IntersectionObserverEntry], this as unknown as IntersectionObserver);
    if (hidden) reveal = show; else show();
   }
   disconnect() {}
   unobserve() {}
   takeRecords() { return []; }
   root = null; rootMargin = ""; thresholds = [];
  } as unknown as typeof IntersectionObserver;
 });
 afterEach(() => {
  globalThis.IntersectionObserver = original;
 });
 it("loads the photo, landmarks and map only once the section is about to be seen (PERF-37)", async () => {
  vi.stubEnv("NEXT_PUBLIC_GOOGLE_MAPS_API_KEY", "test-key");
  hidden = true;
  const request = vi.spyOn(globalThis,"fetch").mockImplementation(async input => {
   const url = String(input);
   return {ok:true,json:async () => url.includes("landmarks") ? [{_id:"one",placeName:"School",latitude:19.2,longitude:72.8,distance:1.419,icon:"/school.svg"}] : {id:"locality-id",image:"/images/empty.gif"}} as Response;
  });
  const client = new QueryClient({defaultOptions:{queries:{retry:false}}});
  const view = render(<QueryClientProvider client={client}><ListingLocality property={property}/></QueryClientProvider>);
  // Off screen: the same loading states as before, and no requests or map.
  expect(screen.getByText("Loading locality…")).toBeInTheDocument();
  expect(screen.getByText("Loading landmarks…")).toBeInTheDocument();
  expect(screen.getByText("Loading map?")).toBeInTheDocument();
  expect(screen.queryByTestId("marker-map")).not.toBeInTheDocument();
  expect(request).not.toHaveBeenCalled();
  // Scrolled near: everything loads.
  act(() => reveal?.());
  expect(await screen.findByText("1.42 kms")).toBeInTheDocument();
  expect(await screen.findByTestId("marker-map")).toBeInTheDocument();
  expect(request).toHaveBeenCalledTimes(2);
  view.unmount(); client.clear(); vi.unstubAllEnvs();
 });
 it("toggles row directions, clears selection on category change, and preserves backend distances", async () => {
  vi.stubEnv("NEXT_PUBLIC_GOOGLE_MAPS_API_KEY", "test-key");
  const request = vi.spyOn(globalThis,"fetch").mockImplementation(async input => {
   const url = String(input);
   return {ok:true,json:async () => url.includes("landmarks") ? [{_id:"one",placeName:url.includes("hospital") ? "Hospital" : "School",latitude:19.2,longitude:72.8,distance:1.419,icon:"https://maps.gstatic.com/icon.png"}] : {id:"locality-id",image:"/images/empty.gif"}} as Response;
  });
  const client = new QueryClient({defaultOptions:{queries:{retry:false}}});
  const view = render(<QueryClientProvider client={client}><ListingLocality property={property}/></QueryClientProvider>);
  expect(await screen.findByText("1.42 kms")).toBeInTheDocument();
  expect(screen.getByRole("link",{name:"Explore Lalbaug"})).toHaveAttribute("href","/locality/locality-id");
  fireEvent.click(screen.getByRole("button",{name:/School.*1\.42/}));
  expect(screen.queryByTestId("marker-map")).not.toBeInTheDocument();
  expect(screen.getByTitle("Driving directions to School")).toHaveAttribute("src",expect.stringContaining("origin=19.12%2C72.91"));
  fireEvent.click(screen.getByRole("button",{name:/School.*1\.42/}));
  expect(screen.getByTestId("marker-map")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button",{name:/School.*1\.42/}));
  fireEvent.click(screen.getByRole("button",{name:"Hospitals"}));
  expect(screen.queryByTitle("Driving directions to School")).not.toBeInTheDocument();
  expect(await screen.findByRole("button",{name:/Hospital.*1\.42/})).toHaveAttribute("aria-pressed","false");
  expect(request.mock.calls.filter(([url])=>String(url).includes("landmarks"))).toHaveLength(2);
  view.unmount(); client.clear(); vi.unstubAllEnvs();
 });
 it("shows locality content without coordinates and never uses sentinel coordinates for the map", async () => {
  const request = vi.spyOn(globalThis,"fetch").mockImplementation(async input => {
   const url = String(input);
   return {ok:true,json:async () => url.includes("landmarks") ? [{_id:"one",placeName:"Nearby School",latitude:19.2,longitude:72.8,distance:1.419,icon:"/school.svg"}] : {id:"locality-id",image:"/images/empty.gif"}} as Response;
  });
  const client = new QueryClient({defaultOptions:{queries:{retry:false}}});
  const view = render(<QueryClientProvider client={client}><ListingLocality property={{...property,projectLocality:undefined,localityName:"Lalbaug",coords:[0,0]}}/></QueryClientProvider>);
  expect(await screen.findByText("Explore Lalbaug")).toBeInTheDocument();
  expect(screen.getByText("Map unavailable for this listing.")).toBeInTheDocument();
  expect(screen.getByText("Nearby directions are unavailable for this listing.")).toBeInTheDocument();
  expect(await screen.findByRole("button",{name:/Nearby School/})).toBeDisabled();
  expect(screen.queryByTestId("marker-map")).not.toBeInTheDocument();
  expect(request).toHaveBeenCalled();
  view.unmount(); client.clear();
 });
 it("uses the listing locality for a hidden project with an ID", async () => {
  const projectId = "67f0e8445817e6ef8d80f822";
  const request = vi.spyOn(globalThis, "fetch").mockResolvedValue({ ok: true, json: async () => [] } as Response);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = render(<QueryClientProvider client={client}><ListingLocality property={{ ...property, projectId, projectHidden: true, localityName: "15th Road" }} /></QueryClientProvider>);
  expect(await screen.findByText("Explore 15th Road")).toBeInTheDocument();
  expect(request.mock.calls[0][0]).toBe("/api/localities?page=1&pageSize=1");
  expect(request).toHaveBeenCalledWith(`/api/localities/landmarks?projectId=${projectId}&category=school`, undefined);
  expect(screen.getByRole("button", { name: "Schools" })).toBeInTheDocument();
  view.unmount();
  client.clear();
 });
 it("hides locality and skips requests when no locality name is available", () => {
  const request = vi.spyOn(globalThis,"fetch");
  const {container}=render(<ListingLocality property={{...property,projectLocality:undefined,locality:"Ghatkopar East"}}/>);
  expect(container).toBeEmptyDOMElement();
  expect(request).not.toHaveBeenCalled();
 });
 it("hides locality when the listing has no project ID", () => {
  const request = vi.spyOn(globalThis, "fetch");
  const { container } = render(<ListingLocality property={{ ...property, projectId: undefined, localityName: "15th Road" }} />);
  expect(container).toBeEmptyDOMElement();
  expect(request).not.toHaveBeenCalled();
 });
});

it("defaults to the Property panel on desktop and displays only the selected tab", async () => {
 const original = window.matchMedia;
 window.matchMedia = vi.fn().mockImplementation(() => ({matches:false,addEventListener:vi.fn(),removeEventListener:vi.fn()}));
 try {
  const property = toProperty({_id:"67f0e8445817e6ef8d80f822",apartmentAmenities:["Fans"]});
  render(<PropertyInfoTabs property={property}/>);
  expect(screen.getByRole("tab",{name:"Property"})).toHaveAttribute("aria-selected","true");
  expect(screen.getAllByRole("tabpanel")).toHaveLength(1);
  expect(screen.queryByRole("tab",{name:"Dimensions"})).not.toBeInTheDocument();
  expect(screen.queryByRole("tab",{name:"Project"})).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole("tab",{name:"Amenities"}));
  expect(screen.getByRole("tab",{name:"Amenities"})).toHaveAttribute("aria-selected","true");
  expect(screen.getAllByRole("tabpanel")).toHaveLength(1);
  expect(screen.getByText("Fans")).toBeInTheDocument();
 } finally {window.matchMedia=original;}
});

it("shows no focus border, outline or underline on the detail tabs", () => {
 const original = window.matchMedia;
 window.matchMedia = vi.fn().mockImplementation(() => ({matches:false,addEventListener:vi.fn(),removeEventListener:vi.fn()}));
 try {
  render(<PropertyInfoTabs property={toProperty({_id:"67f0e8445817e6ef8d80f822",apartmentAmenities:["Fans"]})}/>);
  render(<MediaGallery title="Apartment" tabs={[{ value: "photos", label: "Photos", icon: Images, images: ["/a.jpg"], empty: "" }, { value: "plans", label: "Plans", icon: LayoutGrid, images: ["/plan.jpg"], empty: "" }]} />);
  for (const tab of screen.getAllByRole("tab")) {
   expect(tab).toHaveClass("focus-visible:ring-0", "focus-visible:outline-0");
   expect(tab.className).not.toMatch(/focus-visible:(ring-\[3px\]|outline-1|underline)/);
  }
 } finally {window.matchMedia=original;}
});

it("shows the Locality tab when locality name exists without coordinates", () => {
 const original = window.matchMedia;
 window.matchMedia = vi.fn().mockImplementation(() => ({matches:false,addEventListener:vi.fn(),removeEventListener:vi.fn()}));
 try {
  const property = {...toProperty({_id:"67f0e8445817e6ef8d80f822"}),projectId:"67f0e8445817e6ef8d80f822",projectHidden:false,localityName:"Pali Hill (Lower Part)",coords:[0,0] as [number,number]};
  render(<PropertyInfoTabs property={property}/>);
  expect(screen.getByRole("tab",{name:"Locality"})).toBeInTheDocument();
 } finally {window.matchMedia=original;}
});

it("shows and switches unit configurations in Property and Dimensions panels", async () => {
 const original = window.matchMedia;
 window.matchMedia = vi.fn().mockImplementation(() => ({matches:false,addEventListener:vi.fn(),removeEventListener:vi.fn()}));
 try {
  const base = toProperty({_id:"67f0e8445817e6ef8d80f822",listing_details:{listing_name:"Premier"}});
  const other = {...base, rooms:[{name:"Bedroom",length:11,width:12,area:132}], bhk:3};
  render(<PropertyInfoTabs
    property={{...base,rooms:[{name:"Living",length:10,width:12,area:120}]}}
    configurations={[
      {id:"one",name:"T1-2BHK Premier",property:{...base,rooms:[{name:"Living",length:10,width:12,area:120}],bhk:2}},
      {id:"two",name:"T1-3BHK Premier",property:other},
    ]}
  />);
  await userEvent.click(screen.getByRole("button",{name:"Property unit configuration"}));
  await userEvent.click(screen.getByRole("menuitem",{name:"T1-3BHK Premier"}));
  await userEvent.click(screen.getByRole("button",{name:"Dimensions unit configuration"}));
  expect(screen.getByRole("menuitem",{name:"T1-3BHK Premier"})).toBeInTheDocument();
  await userEvent.keyboard("{Escape}");
  expect(screen.getByRole("tab",{name:"Dimensions"})).toHaveAttribute("aria-selected","true");
  expect(screen.getByText("Bedroom")).toBeInTheDocument();
  expect(screen.queryByText("Living")).not.toBeInTheDocument();
 } finally {window.matchMedia=original;}
});

it("shows a resolved unit configuration on both panels when it is the only option", async () => {
 const original = window.matchMedia;
 window.matchMedia = vi.fn().mockImplementation(() => ({matches:false,addEventListener:vi.fn(),removeEventListener:vi.fn()}));
 try {
  const base = toProperty({_id:"67f0e8445817e6ef8d80f822",listing_details:{listing_name:"Premier"}});
  const property = {...base,rooms:[{name:"Living",length:10,width:12,area:120}]};
  render(<PropertyInfoTabs
    property={property}
    configurations={[{id:"one",name:"T1-2BHK Premier",property}]}
  />);
  await userEvent.click(screen.getByRole("button",{name:"Property unit configuration"}));
  expect(screen.getByRole("menuitem",{name:"T1-2BHK Premier"})).toBeInTheDocument();

  await userEvent.keyboard("{Escape}");
  await userEvent.click(screen.getByRole("tab",{name:"Dimensions"}));
  await userEvent.click(screen.getByRole("button",{name:"Dimensions unit configuration"}));
  expect(screen.getByRole("menuitem",{name:"T1-2BHK Premier"})).toBeInTheDocument();
 } finally {window.matchMedia=original;}
});

it("shows the centered underlined configuration selector in mobile panels", async () => {
 const original = window.matchMedia;
 window.matchMedia = vi.fn().mockImplementation(() => ({matches:true,addEventListener:vi.fn(),removeEventListener:vi.fn()}));
 try {
  const base = toProperty({_id:"67f0e8445817e6ef8d80f822",listing_details:{listing_name:"Premier"}});
  const property = {...base,rooms:[{name:"Living",length:10,width:12,area:120}]};
  const other = {...base,rooms:[{name:"Bedroom",length:11,width:12,area:132}]};
  render(<PropertyInfoTabs
    property={property}
    configurations={[
      {id:"one",name:"T1-2BHK Premier",property},
      {id:"two",name:"T1-3BHK Premier",property:other},
    ]}
  />);

  const selectors = screen.getAllByRole("button",{name:"T1-2BHK Premier"});
  expect(selectors).toHaveLength(2);
  selectors.forEach(selector => expect(selector).toHaveClass("border-b"));

  await userEvent.click(selectors[0]);
  await userEvent.click(screen.getByRole("menuitem",{name:"T1-3BHK Premier"}));
  expect(screen.getAllByRole("button",{name:"T1-3BHK Premier"})).toHaveLength(2);
  expect(screen.getByText("Bedroom")).toBeInTheDocument();
  expect(screen.queryByText("Living")).not.toBeInTheDocument();
 } finally {window.matchMedia=original;}
});

it("switches account menus without navigating and highlights the pathname", async () => {
 const session:Session={user:{id:"account-test",firstName:"Test",lastName:"Owner",phone:"1234567890",role:"owner"},expiresAt:new Date(Date.now()+60000).toISOString()};
 const client=new QueryClient();
 navigation.pathname="/dashboard/my-searches/recommended";
 const view=render(<QueryClientProvider client={client}><AccountSidebar session={session} compact/></QueryClientProvider>);
 try {
  expect(screen.getByRole("link",{name:"Shared"})).toHaveAttribute("href","/dashboard/my-searches/recommended");
  expect(screen.getByRole("link",{name:"Shared"})).toHaveAttribute("aria-current","page");
  const previousCalls=push.mock.calls.length;
  await userEvent.click(screen.getByRole("radio",{name:"Home Owner"}));
  expect(push.mock.calls).toHaveLength(previousCalls);
  expect(screen.getByRole("link",{name:"Visits"})).toHaveAttribute("href","/dashboard/my-listings/my-visits");
  expect(screen.queryByRole("link",{name:"My Listings"})).not.toBeInTheDocument();
 }finally{view.unmount();client.clear();navigation.pathname="/properties/test";}
});
