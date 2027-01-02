import MockAdapter from "axios-mock-adapter";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/services/project-city-index", () => ({
  projectCityLookup: async () => () => undefined,
  withSearchCity: (cityOf: (id: string) => string | undefined) => cityOf,
  isProjectCityIndexReady: () => true,
}));
import { defaultProjectCriteria, defaultPropertyCriteria, parseProjectCriteria } from "@/features/search/criteria";
import { api } from "@/lib/api/client";
import {
  frontendService,
  listingSearchParams,
  projectSearchParams,
  toListingRecord,
  toServiceProject,
  toServiceProperty,
  usesFrontendService,
  type ServiceListingCard,
  type ServiceListingDetail,
  type ServiceProjectCard,
  type ServiceProjectDetail,
} from "@/services/frontend-service";
import { toProject } from "@/services/project-mapper";
import { toProperty, type BackendListing } from "@/services/property-mapper";
import { countProjects, findListingProject, getProjectDetail, listingExtras, resetProjectCache, searchProjects } from "@/services/projects";
import { clearListingSearchCache, countPropertyListings, getListingDetail, searchListings } from "@/services/properties";
import type { Property } from "@/types/models";
import { searchBuildingProjects } from "@/services/building-projects";
import { buildingFilters } from "@/features/search/building-criteria";

/* The rezide-frontend-service adapter: switches, query mapping, and parity with the backend path. */

const SERVICE = "http://frontend-service.test";
let service: MockAdapter;
let backend: MockAdapter;

beforeEach(() => {
  vi.stubEnv("FRONTEND_SERVICE_URL", SERVICE);
  service = new MockAdapter(frontendService);
  backend = new MockAdapter(api);
  resetProjectCache();
  clearListingSearchCache();
  listingExtras.clear();
});
afterEach(() => {
  service.restore();
  backend.restore();
  vi.unstubAllEnvs();
});

/** The backend search row the projects tests use, and the service card for the same project. */
const row = {
  _id: "66f3ca67d7f5683ae57720fa",
  project_name: "Lodha Venezia",
  developer_name: "Lodha Group ",
  locality: "Lalbaug",
  sub_region: "Parel",
  status: "Under Construction",
  possession: "2027-06-07T05:30:00.000Z",
  bhk: "1, 2, 3 & 4 BHK",
  area: "472 - 1416 sqft.",
  acres: "3.18 Acre",
  tower_count: 3,
  no_of_units: 684,
  amenities: "Adult Swimming Pool, Cafe",
  apartment_view_groups: "city skyline,sea view",
  rera_id: "P519,P520",
  images: [{ url: "photo1" }],
  saleRange: { minimumPriceRange: 16191928, maximumPriceRange: 65000000, avgRate: 34305.4 },
  sale_range: "1.62 Cr. - 6.50 Cr.",
  rent_range: "50K - 1.78L",
  rentRange: { minimumPriceRange: 50000, maximumPriceRange: 177867 },
  projectBrochureId: "doc1",
};

const card = (over: Partial<ServiceProjectCard> = {}): ServiceProjectCard => ({
  id: "66f3ca67d7f5683ae57720fa",
  name: "Lodha Venezia",
  developerName: "Lodha Group",
  logo: null,
  city: "Mumbai",
  locality: "Lalbaug",
  subRegion: "Parel",
  region: "South Mumbai",
  coordinates: { lat: 18.99, lng: 72.84 },
  status: "uc",
  statusLabel: "Under Construction",
  possessionDate: "2027-06-07T05:30:00.000Z",
  configurations: "1, 2, 3 & 4 BHK",
  area: { min: 472, max: 1416, label: "472 - 1416 sqft." },
  acres: 3.18,
  plotAreaLabel: "3.18 Acre",
  towers: 3,
  units: 684,
  amenities: { top: ["Adult Swimming Pool", "Cafe"], total: 2 },
  price: { saleMin: 16191928, saleMax: 65000000, ratePerSqft: 34305.4, label: "1.62 Cr. - 6.50 Cr." },
  rent: { min: 50000, max: 177867, label: "50K - 1.78L" },
  reraIds: ["P519", "P520"],
  images: [{ label: null, key: "photo1" }],
  videoUrl: null,
  vrTourUrl: null,
  brochureKey: "doc1",
  views: ["city skyline", "sea view"],
  projectType: "Gated Amenities",
  configurationPlans: [],
  ...over,
});

const page = <T,>(data: T[], total = data.length, perPage = 9) => ({ data, meta: { page: 1, perPage, total, pageCount: Math.max(1, Math.ceil(total / perPage)), hasNext: false, hasPrev: false } });

it("keeps v1 project cards but counts only available listings through v2", async () => {
  const filters = buildingFilters(new URLSearchParams("city=Mumbai&searchQuery=Oberoi+Splendor&page=2&pageSize=18"));
  backend.onPost("/Inventory/project/filter/new", filters).reply(200, {
    result_count: 37,
    data: [{ ...row, project_name: "Oberoi Splendor", rental_count: 24, sale_count: 5 }],
  });
  service.onGet(`${SERVICE}/v2/customers/listings`).reply(config => {
    expect(config.params).toMatchObject({ city: ["Mumbai"], q: "Oberoi Splendor", category: "home", availability: ["659302fcd10433fa2dbb7c8a"], countOnly: true });
    return [200, { total: config.params.purpose === "rent" ? 21 : 8 }];
  });
  const result = await searchBuildingProjects(filters);
  expect(result.result_count).toBe(37);
  expect(result.data[0]).toMatchObject({ rentalCount: 21, saleCount: 8, project: { id: row._id, name: "Oberoi Splendor" } });
  expect(service.history.get).toHaveLength(2);
  await searchBuildingProjects(filters);
  expect(service.history.get).toHaveLength(2);
  expect(backend.history.post).toHaveLength(2);
  expect(backend.history.get).toHaveLength(0);
});

it("uses available v2 listing counts for the listing detail mini project card", async () => {
  backend.onPost("/Inventory/project/ids", { projectIds: [row._id] }).reply(200, { data: [row] });
  service.onGet(`${SERVICE}/v2/customers/listings`).reply(config => {
    expect(config.params).toMatchObject({ q: "Lodha Venezia", city: ["Mumbai"], category: "home", availability: ["659302fcd10433fa2dbb7c8a"], countOnly: true });
    return [200, { total: config.params.purpose === "rent" ? 3 : 7 }];
  });
  expect(await findListingProject(row._id, "Mumbai")).toMatchObject({ project: { id: row._id }, projectStock: { rent: 3, sale: 7 } });
  await findListingProject(row._id, "Mumbai");
  expect(service.history.get).toHaveLength(2);
  expect(backend.history.post.map(request => request.url)).toEqual(["/Inventory/project/ids"]);
});

describe("switches", () => {
  it("are off without FRONTEND_SERVICE_URL, all on with it, or the listed routes only", () => {
    vi.stubEnv("FRONTEND_SERVICE_URL", "");
    expect(usesFrontendService("projects")).toBe(false);
    vi.stubEnv("FRONTEND_SERVICE_URL", SERVICE);
    expect(["projects", "project-detail", "listings", "listing-detail", "developer-detail"].every((r) => usesFrontendService(r as never))).toBe(true);
    vi.stubEnv("FRONTEND_SERVICE_ROUTES", "projects, listings");
    expect(usesFrontendService("projects")).toBe(true);
    expect(usesFrontendService("listing-detail")).toBe(false);
  });
});

describe("project search", () => {
  it("maps every filter of the search page to the service's query", () => {
    const c = parseProjectCriteria(
      new URLSearchParams("city=Bengaluru&q=lodha&status=uc&loc=Parel&locality=Lalbaug&budget=premium&budget=luxury&year=2027&view=Sea+View&ptype=650c671ba3021fab1835c038&unit=Penthouse&bhk=3+BHK&amin=500&amax=2000&with=Video&period=Possession+in+%2727&sort=price-asc&per=18&page=2"),
    );
    expect(projectSearchParams(c)).toEqual({
      city: ["Bengaluru"],
      q: "lodha",
      status: ["uc"],
      period: "Possession in '27",
      subRegion: ["Parel"],
      locality: ["Lalbaug"],
      budget: ["premium", "luxury"],
      possessionYear: [2027],
      view: ["Sea View"],
      projectType: ["650c671ba3021fab1835c038"],
      unitType: ["Penthouse"],
      bhk: ["3 BHK"],
      minArea: 500,
      maxArea: 2000,
      media: ["Video"],
      sort: "price-asc",
      page: 2,
      perPage: 18,
    });
  });

  it("gives the same Project as the backend row for the same project (parity)", () => {
    expect(toServiceProject(card(), "Mumbai")).toEqual(toProject(row, "Mumbai"));
  });

  it("keeps New Launch, the Details table, video and tour from the card", () => {
    const p = toServiceProject(
      card({ status: "nl", videoUrl: "https://youtu.be/x", vrTourUrl: "https://tour.example/1", configurationPlans: [{ bhk: "2 BHK", areaMin: 850, areaMax: 1000, saleMin: 2e7, saleMax: 3e7, rentMin: null, rentMax: null, unitPlans: ["plan1", "plan1"] }] }),
      "Mumbai",
    );
    expect(p.status).toBe("nl");
    expect(p.videoUrl).toBe("https://youtu.be/x");
    expect(p.vrTourUrl).toBe("https://tour.example/1");
    expect(p.configurationPlans).toEqual([{ bhk: "2 BHK", areaMin: 850, areaMax: 1000, saleMin: 2e7, saleMax: 3e7, rentMin: undefined, rentMax: undefined, unitPlans: ["https://cdn.rezide.in/images/plan1.jpeg"] }]);
  });

  it("keeps the rate per sq ft when the card has no price range (as the backend row did)", () => {
    const priced = { ...row, saleRange: { minimumPriceRange: 0, maximumPriceRange: 0, avgRate: 17512 } };
    expect(toServiceProject(card({ price: { saleMin: null, saleMax: null, ratePerSqft: 17512, label: null } }), "Mumbai")).toMatchObject({
      priceFrom: toProject(priced, "Mumbai").priceFrom,
      ratePerSqft: 17512,
    });
  });

  it("summarises amenities as the backend card did", () => {
    expect(toServiceProject(card({ amenities: { top: ["Pool", "Gym", "Spa"], total: 3 } }), "Mumbai").amenities).toEqual(["Pool", "Gym", "Spa"]);
    expect(toServiceProject(card({ amenities: { top: ["Pool", "Gym", "Spa"], total: 23 } }), "Mumbai").amenities).toEqual(["Pool", "Gym +21"]);
  });

  it("searches with one service request: possession years need no full download, cards need no second request", async () => {
    service.onGet(`${SERVICE}/v2/customers/projects`).reply((config) => {
      expect(config.params).toMatchObject({ city: ["Mumbai"], possessionYear: [2027, 2028], budget: ["value", "luxury"] });
      return [200, page([card()], 40)];
    });
    const result = await searchProjects(defaultProjectCriteria({ years: [2027, 2028], budget: ["value", "luxury"] }));
    expect(result).toMatchObject({ total: 40, page: 1, perPage: 9, pageCount: 5 });
    expect(result.items.map((p) => p.name)).toEqual(["Lodha Venezia"]);
    expect(backend.history.post).toHaveLength(0);
  });

  it("counts with countOnly", async () => {
    service.onGet(`${SERVICE}/v2/customers/projects`).reply((config) => (config.params.countOnly ? [200, { total: 123 }] : [500]));
    expect(await countProjects(defaultProjectCriteria({ status: ["rtm"] }))).toBe(123);
  });

  it("turns a service failure into the app's 502", async () => {
    service.onGet(`${SERVICE}/v2/customers/projects`).reply(500, { error: { code: "INTERNAL", message: "x" } });
    await expect(searchProjects(defaultProjectCriteria())).rejects.toMatchObject({ status: 502 });
  });

  it("keeps a single search term on the service", async () => {
    service.onGet(`${SERVICE}/v2/customers/projects`).reply((config) => {
      expect(config.params.q).toBe("Lodha");
      return [200, page([card()], 38)];
    });
    expect((await searchProjects(defaultProjectCriteria({ q: "Lodha" }))).total).toBe(38);
    expect(backend.history.post).toHaveLength(0);
  });

  it("sends a search with several terms to the backend, which matches any of them, and keeps the cards' Details tables", async () => {
    backend.onPost("/Inventory/project/filter/new").reply((config) => {
      expect(JSON.parse(config.data).project_names_localities_subRegions).toEqual(["Lodha", "Oberoi"]);
      return [200, { data: [row], result_count: 56 }];
    });
    backend.onPost("/Inventory/project/ids").reply(200, { data: [row] });
    const result = await searchProjects(defaultProjectCriteria({ q: "Lodha,Oberoi" }));
    expect(result.total).toBe(56);
    expect(service.history.get).toHaveLength(0);
    // The service's cards carry the Details table; backend rows need it loaded.
    expect(backend.history.post.map((request) => request.url)).toContain("/Inventory/project/ids");
  });

  it("counts a search with several terms on the backend too", async () => {
    backend.onPost("/Inventory/project/filter/new/count").reply((config) => {
      expect(JSON.parse(config.data).project_names_localities_subRegions).toEqual(["Lodha", "Oberoi"]);
      return [200, { result_count: 56 }];
    });
    expect(await countProjects(defaultProjectCriteria({ q: "Lodha,Oberoi" }))).toBe(56);
    expect(service.history.get).toHaveLength(0);
  });
});

describe("project detail", () => {
  const detail = (): ServiceProjectDetail => ({
    ...card(),
    address: "GD Ambekar Marg",
    description: "About it.",
    highlights: ["Near the sea"],
    apartmentViews: ["sea"],
    amenityList: ["Pool", "Gym"],
    completionDate: "2027-06-07T05:30:00.000Z",
    reras: [{ id: "P519", link: "https://maharera.example/1", qrKey: "qr1" }],
    gallery: { photos: [{ label: "Artist Impression - Project Elevation", key: "a" }], plans: [{ label: "Site Plan", key: "sp" }], amenities: [{ label: "Swimming Pool", key: "c" }], sampleFlats: [{ label: null, key: "b" }], videos: [{ label: null, key: "https://youtu.be/x" }] },
    similarProjectIds: ["66f3ca67d7f5683ae57720fb"],
    developer: { id: "d1", name: "Lodha Group", description: "A developer.", established: "1980", logo: "dev-logo", headquarters: "Mumbai, Maharashtra", cities: ["Mumbai", "Pune"] },
  });

  it("builds the page from one service read, with the extras as before", async () => {
    service.onGet(`${SERVICE}/v2/customers/projects/66f3ca67d7f5683ae57720fa`).reply(200, { data: detail() });
    // Similar projects by id; nearby by the sub-region.
    service.onGet(`${SERVICE}/v2/customers/projects`).reply((config) =>
      config.params.ids ? [200, page([card({ id: "66f3ca67d7f5683ae57720fb", name: "Similar One" })])] : [200, page([card({ id: "66f3ca67d7f5683ae57720fc", name: "Nearby One" })])],
    );
    service.onGet(`${SERVICE}/v2/customers/listings`).reply(200, page([]));
    backend.onAny().reply(200, {});
    const d = await getProjectDetail("66f3ca67d7f5683ae57720fa");
    expect(d.project).toMatchObject({
      name: "Lodha Venezia",
      address: "GD Ambekar Marg",
      description: "About it.",
      highlights: ["Near the sea"],
      amenities: ["Pool", "Gym"],
      reras: [{ id: "P519", link: "https://maharera.example/1" }],
      projectType: "Gated Amenities",
      developerProfile: { id: "d1", name: "Lodha Group", headquarters: "Mumbai, Maharashtra", established: "1980", cities: ["Mumbai", "Pune"] },
    });
    expect(d.project.planImages).toEqual(["https://cdn.rezide.in/images/sp.jpeg"]);
    expect(d.project.planImageCaptions).toEqual(["Site Plan"]);
    expect(d.project.amenityImageCaptions).toEqual(["Swimming Pool"]);
    expect(d.similar?.map((p) => p.name)).toEqual(["Similar One"]);
    expect(d.nearby?.map((p) => p.name)).toEqual(["Nearby One"]);
    // The backend's project endpoints aren't read for the project itself.
    expect(backend.history.get.filter((r) => r.url?.startsWith("/Inventory/project/"))).toHaveLength(0);
  });

  it("is a 404 when the service has no such live project", async () => {
    service.onGet(`${SERVICE}/v2/customers/projects/66f3ca67d7f5683ae57720fa`).reply(404, { error: { code: "NOT_FOUND", message: "Project not found." } });
    await expect(getProjectDetail("66f3ca67d7f5683ae57720fa")).rejects.toMatchObject({ status: 404 });
  });
});

/** The backend listing the properties tests use, and the service card for the same listing. */
const backendListing = (): BackendListing => ({
  _id: "67f0e8445817e6ef8d80f822",
  listing_type: "home",
  listing_id: "AB12CD34",
  createdAt: "2026-11-04T10:36:54.436Z",
  lastUpdate: "2026-11-04T16:08:19.031Z",
  firm_name: "Buildstone Realty",
  broker_and_agent: { broker_id: "b1", firm_id: "f1" },
  video: "vid1",
  images: { apartment: [{ url: "img1" }, { url: "img2" }] },
  listing_address: { city: "Mumbai", subregion: "Powai", latitude: 19.12, longitude: 72.91 },
  listing_details: {
    listing_name: "C - 601,  Lodha Bellagio",
    listing_status: "approved",
    unit_type: "Apartment",
    area: 1300,
    area_type: "total_usable_area",
    bhk: { _id: "x", name: "3 BHK" },
    no_of_bathrooms: "3",
    no_of_parkings: "2",
    exit_direction: "E",
    project: { _id: "66f3ca67d7f5683ae57720fa", general_information: { project_name: "Lodha Bellagio" } },
  },
  commercial_details: { property_purpose: "sale", property_price: 80000000, furnishing: { name: "Semi Furnished" }, available_from: "2026-11-04 16:06:10.757625" },
});

const listingCard = (over: Partial<ServiceListingCard> = {}): ServiceListingCard => ({
  id: "67f0e8445817e6ef8d80f822",
  listingCode: "AB12CD34",
  title: "C - 601, Lodha Bellagio",
  category: "home",
  purpose: "sale",
  unitType: "Apartment",
  price: { amount: 80000000, hidden: false, ratePerSqft: null, deposit: null },
  area: { value: 1300, type: "total_usable_area" },
  bhk: "3 BHK",
  bathrooms: 3,
  balconies: null,
  parkings: 2,
  furnishing: "Semi Furnished",
  facing: "E",
  images: [{ label: null, key: "img1" }, { label: null, key: "img2" }],
  photoSource: "listing",
  media: { photo: true, video: true, vrTour: false },
  availability: { status: null, availableFrom: "2026-11-04T16:06:10.757Z" },
  location: { city: "Mumbai", locality: "Powai", localityName: null, label: null, coordinates: { lat: 19.12, lng: 72.91 } },
  project: { id: "66f3ca67d7f5683ae57720fa", name: "Lodha Bellagio" },
  projectName: "Lodha Bellagio",
  realtor: { brokerId: "b1", firmId: "f1", firmName: "Buildstone Realty", name: null, firstName: null, photoKey: null, since: null, languages: [], maskedPhone: null },
  listedAt: "2026-11-04T10:36:54.436Z",
  updatedAt: "2026-11-04T16:08:19.031Z",
  ...over,
});

/** What a listing card shows (detail-only fields are compared in the detail tests). */
const CARD_FIELDS: (keyof Property)[] = [
  "id", "listingCode", "title", "category", "intent", "unitType", "city", "locality", "projectId", "projectName", "price", "priceHidden",
  "areaSqft", "areaKnown", "areaType", "areaBasis", "bhk", "bhkLabel", "bathrooms", "parking", "furnishing", "furnishingLabel", "facing",
  "media", "specs", "images", "photoSource", "availability", "locationLabel", "ratePerSqft", "coords", "realtorId", "realtorFirm",
  "realtorFirmId", "verification", "updatedAt", "listedAt", "availableFrom", "securityDeposit",
];
const pick = (p: Property) => Object.fromEntries(CARD_FIELDS.map((k) => [k, p[k]]));

describe("listing search", () => {
  it("gives the same card as the backend record for the same listing (parity)", () => {
    expect(pick(toServiceProperty(listingCard()))).toEqual(pick(toProperty(backendListing())));
  });

  it("carries what the card and its realtor popup show, so neither looks the realtor up", () => {
    const realtor = { brokerId: "b1", firmId: "f1", firmName: "AssetPro", name: "Gautam Rao", firstName: "Gautam", photoKey: "5584b1e2", since: "1994", languages: ["Konkani", "Marathi"], maskedPhone: "+9198210XXXXX" };
    expect(toServiceProperty(listingCard({ realtor }))).toMatchObject({
      realtorId: "b1",
      realtorFirm: "AssetPro",
      realtorProfile: { name: "Gautam Rao", firstName: "Gautam", photo: "https://api.rezide.in/v1/admin/file/upload/5584b1e2", since: "1994", languages: ["Konkani", "Marathi"], maskedPhone: "+9198210XXXXX" },
    });
    expect(toServiceProperty(listingCard({ realtor: { ...realtor, photoKey: null, since: null, maskedPhone: null } })).realtorProfile).toMatchObject({ photo: "", since: "", maskedPhone: "" });
    // Not found by the service: the card looks the realtor up, as before.
    expect(toServiceProperty(listingCard())).not.toHaveProperty("realtorProfile");
  });

  it("keeps a withheld price withheld, and photo fallbacks as their source", () => {
    const hidden = toServiceProperty(listingCard({ price: { amount: null, hidden: true, ratePerSqft: null, deposit: null } }));
    expect(hidden).toMatchObject({ price: 0, priceHidden: true, ratePerSqft: undefined });
    const flats = toServiceProperty(listingCard({ project: null, projectName: null, photoSource: "sample-flat", images: [{ label: "2 BHK", key: "flat1" }] }));
    expect(flats).toMatchObject({ photoSource: "sample-flat", images: ["https://cdn.rezide.in/images/flat1.jpeg"] });
    expect(flats.projectId).toBeUndefined();
    expect(toServiceProperty(listingCard({ photoSource: "none", images: [] })).photoSource).toBe("placeholder");
  });

  it("maps the drawer's filters with the backend's values (master ids, 4+ parking, unit type names)", () => {
    const c = defaultPropertyCriteria({ intent: "rent", q: " powai ", localities: ["Andheri"], bhk: ["2 BHK"], furnishing: ["Semi Furnished"], parking: ["4+"], unitTypes: ["Penthouse"], budgetMin: 50000, budgetMax: 150000, areaMin: 500, sort: "area-desc", availability: ["0"] });
    expect(listingSearchParams(c, ["Lodha Bellagio"])).toEqual({
      category: "home",
      purpose: "rent",
      city: ["Mumbai"],
      q: "powai",
      locality: ["Andheri"],
      project: ["Lodha Bellagio"],
      unitType: ["Pent House"],
      bhk: ["64de062c4f5f0ae6e602328a"],
      furnishing: ["650eb6b2a1a78c56b3fac96e"],
      availability: ["0"],
      minBudget: 50000,
      maxBudget: 150000,
      minArea: 500,
      parkings: ["4", ">"],
      sort: "area-desc",
      page: 1,
      perPage: 9,
    });
    expect(listingSearchParams(defaultPropertyCriteria({ category: "offices", intent: "buy" }))).toMatchObject({ category: "office", purpose: "sale" });
  });

  it("sorts by area in the service, without the city's local copy", async () => {
    service.onGet(`${SERVICE}/v2/customers/listings`).reply((config) => {
      expect(config.params.sort).toBe("area-asc");
      return [200, page([listingCard()], 31)];
    });
    const result = await searchListings(defaultPropertyCriteria({ sort: "area-asc" }));
    expect(result).toMatchObject({ total: 31, pageCount: 4 });
    expect(backend.history.post).toHaveLength(0);
  });

  it("keeps a single search term on the service", async () => {
    service.onGet(`${SERVICE}/v2/customers/listings`).reply((config) => {
      expect(config.params.q).toBe("Oberoi 360 West");
      return [200, page([listingCard()], 1)];
    });
    await searchListings(defaultPropertyCriteria({ q: "Oberoi 360 West" }));
    expect(service.history.get).toHaveLength(1);
    expect(backend.history.post).toHaveLength(0);
  });

  it("sends a search with several terms to the backend, which matches any of them (the service takes one)", async () => {
    backend.onPost("/inventory/Listing/mobile/all").reply((config) => {
      expect(JSON.parse(config.data).project_names_localities).toEqual(["Oberoi 360 West", "DLF The Westpark"]);
      return [200, { data: [], result_sale: 4, result_rent: 3 }];
    });
    const result = await searchListings(defaultPropertyCriteria({ q: "Oberoi 360 West,DLF The Westpark" }));
    expect(result.total).toBe(4);
    expect(service.history.get).toHaveLength(0);
  });

  it("counts a search with several terms on the backend too", async () => {
    backend.onPost("/inventory/Listing/mobile/filter/count").reply((config) => {
      expect(JSON.parse(config.data).project_names_localities).toEqual(["Lodha", "Oberoi"]);
      return [200, { result_sale: 10, result_rent: 2 }];
    });
    expect(await countPropertyListings(defaultPropertyCriteria({ q: "Lodha,Oberoi" }))).toBe(10);
    expect(service.history.get).toHaveLength(0);
  });
});

describe("listing detail", () => {
  const detail = (over: Partial<ServiceListingDetail> = {}): ServiceListingDetail => ({
    ...listingCard({ purpose: "rent", price: { amount: 120000, hidden: false, ratePerSqft: 135, deposit: 300000 } }),
    verified: true,
    projectHidden: false,
    keyFeatures: ["Gated Community"],
    apartmentAmenities: ["Intercom"],
    furnishingAmenities: ["Fans"],
    gallery: { apartment: [{ label: "Kitchen", key: "img1" }], exteriorDay: [], exteriorNight: [], plans: [{ label: "Unit Plan", key: "unit-plan" }] },
    videoKey: "vid1",
    vrTourUrl: null,
    details: { buildingType: "Gated Amenities", buildingAge: 13, buildingAgeLabel: null, entryDirection: "NW", view: "JVLR", flooring: "Vitrified Tile", lifts: 4, region: "Western Suburbs", floor: null, floorLabel: null, totalFloors: null, unitNo: null, tower: null },
    visit: { day: "Everyday", particularDay: null, startTime: "2024-02-24T10:00:00.000Z", endTime: "2024-11-21T18:00:00.000Z", occupancy: "Vacant with keys" },
    rooms: [{ name: "Kitchen", length: 9.33, breadth: 7.83, area: 73.11 }],
    projectInfo: { id: "66f3ca67d7f5683ae57720fa", name: "Lodha Bellagio", city: "Mumbai", locality: "JVLR", subRegion: "Jogeshwari East", region: "Western Suburbs", coordinates: { lat: 19.14, lng: 72.86 }, amenities: ["Pool"], amenityImages: [{ label: "Gym", key: "gym" }], photos: [{ label: "Elevation", key: "elev" }] },
    enquiryReference: "Lodha Bellagio",
    ...over,
  });

  it("shows the page's fields, and only what the owner shows", async () => {
    service.onGet(`${SERVICE}/v2/customers/listings/67f0e8445817e6ef8d80f822`).reply(200, { data: detail() });
    backend.onGet("/inventory/Listing/67f0e8445817e6ef8d80f822").reply(200, { listing_details: { bhk: { _id: "bhk-id" } } });
    backend.onPost("/inventory/Listing/mobile/all").reply(200, { data: [] });
    backend.onAny().reply(200, {});
    const { property } = await getListingDetail("67f0e8445817e6ef8d80f822");
    expect(property).toMatchObject({
      intent: "rent",
      price: 120000,
      securityDeposit: 300000,
      keyFeatures: ["Gated Community"],
      furnishingItems: ["Fans"],
      flooring: "Vitrified Tile",
      lifts: 4,
      vastuEntry: "North West",
      ageYears: 13,
      rooms: [{ name: "Kitchen", length: 9.33, width: 7.83, area: 73.11 }],
      projectAmenities: ["Pool"],
      videoUrl: "https://cdn.rezide.in/images/vid1.mp4",
      enquiryReference: "Lodha Bellagio",
      visit: { days: "Everyday", timings: "10:00 AM – 6:00 PM", showingStatus: "Vacant with keys" },
    });
    expect(property.unitNo).toBeUndefined();
    expect(property.tower).toBeUndefined();
    expect(property.floor).toBeUndefined();
    expect(property.complexPhotos?.map((p) => p.url)).toEqual(["https://cdn.rezide.in/images/elev.jpeg", "https://cdn.rezide.in/images/gym.jpeg"]);
    expect(property.planPhotos).toEqual([{ url: "https://cdn.rezide.in/images/unit-plan.jpeg", label: "Unit Plan" }]);
    expect(backend.history.get.filter((r) => r.url?.startsWith("/inventory/Listing/"))).toHaveLength(1);
    const similarRequest = backend.history.post.find((r) => r.url === "/inventory/Listing/mobile/all");
    expect(JSON.parse(similarRequest?.data)).toEqual({ bhk: "bhk-id", pageSize: 10, property_purpose: "rent" });
  });

  it("offers the unit's configuration in the Property and Dimensions menu (v1's config_name)", async () => {
    service.onGet(`${SERVICE}/v2/customers/listings/67f0e8445817e6ef8d80f822`).reply(200, { data: detail({ configuration: { id: "cfg1", name: "A-3BHK-1276" } }) });
    service.onGet(`${SERVICE}/v2/customers/listings`).reply(200, page([]));
    backend.onAny().reply(200, {});
    const { property, configurations } = await getListingDetail("67f0e8445817e6ef8d80f822");
    expect(configurations).toEqual([{ id: "cfg1", name: "A-3BHK-1276", property }]);
  });

  it("offers no configuration menu when the service names none", async () => {
    service.onGet(`${SERVICE}/v2/customers/listings/67f0e8445817e6ef8d80f822`).reply(200, { data: detail({ configuration: null }) });
    service.onGet(`${SERVICE}/v2/customers/listings`).reply(200, page([]));
    backend.onAny().reply(200, {});
    expect((await getListingDetail("67f0e8445817e6ef8d80f822")).configurations).toEqual([]);
  });

  it("marks a hidden project hidden", async () => {
    service.onGet(`${SERVICE}/v2/customers/listings/67f0e8445817e6ef8d80f822`).reply(200, { data: detail({ project: null, projectInfo: null, projectHidden: true }) });
    service.onGet(`${SERVICE}/v2/customers/listings`).reply(200, page([]));
    backend.onAny().reply(200, {});
    const { property, project } = await getListingDetail("67f0e8445817e6ef8d80f822");
    expect(property.projectHidden).toBe(true);
    expect(property.projectId).toBeUndefined();
    expect(project).toBeNull();
  });

  it("renders sample-flat photos without exposing hidden project metadata", async () => {
    const id = "69958fc5ed3ff3634302c585";
    service.onGet(`${SERVICE}/v2/customers/listings/${id}`).reply(200, {
      data: detail({
        id, project: null, projectName: null, projectInfo: null, projectHidden: true,
        photoSource: "sample-flat",
        images: [{ label: "3 BHK", key: "flat1" }],
        gallery: { apartment: [], exteriorDay: [], exteriorNight: [], plans: [] },
      }),
    });
    backend.onAny().reply(200, {});
    const { property, project } = await getListingDetail(id);
    expect(property).toMatchObject({
      projectHidden: true,
      photoSource: "sample-flat",
      galleryPhotos: [{ label: "3 BHK", url: "https://cdn.rezide.in/images/flat1.jpeg" }],
    });
    expect(property.projectId).toBeUndefined();
    expect(project).toBeNull();
  });

  it("is a 404 when the service has no such live listing", async () => {
    service.onGet(`${SERVICE}/v2/customers/listings/67f0e8445817e6ef8d80f822`).reply(404, { error: { code: "NOT_FOUND", message: "Listing not found." } });
    await expect(getListingDetail("67f0e8445817e6ef8d80f822")).rejects.toMatchObject({ status: 404 });
  });

  it("the record keeps a card's realtor and project", () => {
    expect(toListingRecord(listingCard()).broker_and_agent).toEqual({ broker_id: "b1", firm_id: "f1" });
  });

  it("names a project the listing only names (no linked project), as before", () => {
    expect(toServiceProperty(listingCard({ project: null, projectName: "Raj Madhur" })).projectName).toBe("Raj Madhur");
  });
});
