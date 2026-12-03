import type { NextConfig } from "next";

const permanentRedirects: [string, string][] = [
  // Company
  ["/aboutus/:path*", "/about/"],
  ["/our-team/:path*", "/about/team/"],
  ["/our-clients/:path*", "/about/clients/"],
  ["/our-journey/:path*", "/about/#journey"],
  ["/certification/:path*", "/about/certifications/"],
  ["/contact-us/:path*", "/contact/"],
  ["/career/:path*", "/careers/"],
  // Resources
  ["/brochure/:path*", "/resources/brochures/"],
  ["/case-studies/:path*", "/resources/case-studies/"],
  ["/blogs/:path*", "/resources/blogs/"],
  ["/blogs4/:path*", "/resources/blogs/"],
  ["/feed/:path*", "/resources/blogs/"],
  // Unified Renewable Solution
  ["/plant-scada/:path*", "/solutions/urs/scada/"],
  ["/wind-scada/:path*", "/solutions/urs/scada/"],
  ["/central-monitoring-system/:path*", "/solutions/urs/cms/"],
  ["/unified-renewable-solution/:path*", "/solutions/urs/"],
  // PM KUSUM & Electrical Panels
  ["/pm-kusum/:path*", "/solutions/pm-kusum/"],
  ["/electrical-panels/:path*", "/solutions/electrical-panels/"],
  ["/electrical-panels-2/:path*", "/solutions/electrical-panels/"],
  // Water
  ["/water-solutions/:path*", "/solutions/water/"],
  ["/water-treatment-plants-and-water-supply-schemes/:path*", "/solutions/water/wtp/"],
  ["/sewage-treatment-plant-stp/:path*", "/solutions/water/stp/"],
  ["/effluent-treatment-plant-etp/:path*", "/solutions/water/etp/"],
  ["/lift-irrigation/:path*", "/solutions/water/lift-irrigation/"],
  ["/micro-irrigation/:path*", "/solutions/water/micro-irrigation/"],
  ["/centralized-scada-system/:path*", "/solutions/water/centralized-scada/"],
  // Industrial IoT
  ["/industrial-iot/:path*", "/solutions/industrial-iot/"],
  ["/solarwiz-solar-solutions/:path*", "/solutions/industrial-iot/solarwiz/"],
  ["/waterwiz/:path*", "/solutions/industrial-iot/waterwiz/"],
  ["/machinewiz/:path*", "/solutions/industrial-iot/machinewiz/"],
  ["/asset-management/:path*", "/solutions/industrial-iot/asset-management/"],
  ["/asset-management-2/:path*", "/solutions/industrial-iot/asset-management/"],
  // Infrastructure
  ["/infrastructure/:path*", "/solutions/infrastructure/"],
  ["/tunnel/:path*", "/solutions/infrastructure/tunnel/"],
  ["/datacenter/:path*", "/solutions/infrastructure/data-center/"],
  ["/industrial-automation-solution/:path*", "/solutions/infrastructure/automation/"],
  ["/turnkey/:path*", "/solutions/infrastructure/"],
  // Old blog posts → /resources/blogs/<post>/
  ["/unlocking-renewable-energy-insights-with-reportwiz/:path*", "/resources/blogs/unlocking-renewable-energy-insights-with-reportwiz/"],
  ["/embracing-the-future-of-power-the-rise-of-hybrid-ac-dc-systems/:path*", "/resources/blogs/embracing-the-future-of-power-the-rise-of-hybrid-ac-dc-systems/"],
  ["/edge-ai-and-scada-transforming-water-management-2/:path*", "/resources/blogs/embracing-the-future-of-power-the-rise-of-hybrid-ac-dc-systems/"],
  ["/edge-ai-and-scada-transforming-water-management/:path*", "/resources/blogs/edge-ai-and-scada-transforming-water-management/"],
  ["/how-iec-61499-speeds-up-digitalization/:path*", "/resources/blogs/how-iec-61499-speeds-up-digitalization/"],
  ["/how-to-maintain-solar-panels-for-maximum-efficiency/:path*", "/resources/blogs/how-to-maintain-solar-panels-for-maximum-efficiency/"],
  ["/preventing-plant-failures-with-change-management/:path*", "/resources/blogs/preventing-plant-failures-with-change-management/"],
  ["/software-defined-automation-sda-for-smarter-industry/:path*", "/resources/blogs/software-defined-automation-sda-for-smarter-industry/"],
  ["/key-power-sector-developments-in-the-mena-region/:path*", "/resources/blogs/key-power-sector-developments-in-the-mena-region/"],
  ["/whats-new-in-plant-scada-for-2026/:path*", "/resources/blogs/whats-new-in-plant-scada-for-2026/"],
  ["/digital-tools-driving-the-clean-energy-transformation-the-impact-of-scada-and-cms/:path*", "/resources/blogs/digital-tools-driving-the-clean-energy-transformation-the-impact-of-scada-and-cms/"],
  ["/remote-monitoring-enhances-industrial-operations/:path*", "/resources/blogs/remote-monitoring-enhances-industrial-operations/"],
  ["/biofuels-and-saf-advancing-energy-transition-through-digitalization-and-electrification/:path*", "/resources/blogs/biofuels-and-saf-advancing-energy-transition-through-digitalization-and-electrification/"],
  ["/how-power-quality-affects-effective-electrical-asset-use/:path*", "/resources/blogs/how-power-quality-affects-effective-electrical-asset-use/"],
  ["/shaping-tomorrow-innovations-and-uses-of-ai-in-energy-systems/:path*", "/resources/blogs/shaping-tomorrow-innovations-and-uses-of-ai-in-energy-systems/"],
  ["/11-reasons-why-more-businesses-are-switching-to-solar-in-2025/:path*", "/resources/blogs/11-reasons-why-more-businesses-are-switching-to-solar-in-2025/"],
  ["/unlocking-hydrogen-for-clean-energy/:path*", "/resources/blogs/unlocking-hydrogen-for-clean-energy/"],
  ["/revolutionizing-solar-energy-management-with-aepl/:path*", "/resources/blogs/revolutionizing-solar-energy-management-with-aepl/"],
  ["/bess-revolutionizing-renewable-energy-integration/:path*", "/resources/blogs/bess-revolutionizing-renewable-energy-integration/"],
  ["/boosting-efficiency-in-the-power-sector/:path*", "/resources/blogs/boosting-efficiency-in-the-power-sector/"],
  ["/digital-transformation-powering-energy-transition/:path*", "/resources/blogs/digital-transformation-powering-energy-transition/"],
  ["/top-renewable-energy-trends-2025/:path*", "/resources/blogs/top-renewable-energy-trends-2025/"],
  ["/roadmap-to-sustainability-minimizing-downtime-with-proactive-electrical-asset-management/:path*", "/resources/blogs/roadmap-to-sustainability-minimizing-downtime-with-proactive-electrical-asset-management/"],
  ["/renewable-energy-key-obstacles/:path*", "/resources/blogs/renewable-energy-key-obstacles/"],
  ["/how-energy-efficiency-enhances-industrial-performance/:path*", "/resources/blogs/how-energy-efficiency-enhances-industrial-performance/"],
  ["/enhancing-industrial-efficiency-and-sustainability/:path*", "/resources/blogs/enhancing-industrial-efficiency-and-sustainability/"],
  ["/enhancing-industrial-efficiency-and-sustainability-2/:path*", "/resources/blogs/enhancing-industrial-efficiency-and-sustainability/"],
  ["/optimizing-data-centers-for-ai-inference/:path*", "/resources/blogs/optimizing-data-centers-for-ai-inference/"],
  ["/maximizing-power-plant-profitability-with-advanced-process-controls/:path*", "/resources/blogs/maximizing-power-plant-profitability-with-advanced-process-controls/"],
  ["/powering-the-future-how-cloud-solutions-are-transforming-the-energy-sector/:path*", "/resources/blogs/powering-the-future-how-cloud-solutions-are-transforming-the-energy-sector/"],
  ["/industrial-ai-unleashed-transforming-operations-and-driving-innovation/:path*", "/resources/blogs/industrial-ai-unleashed-transforming-operations-and-driving-innovation/"],
  ["/drying-reserves-navigating-industrial-challenges-amid-water-scarcity/:path*", "/resources/blogs/drying-reserves-navigating-industrial-challenges-amid-water-scarcity/"],
  ["/taking-industrial-asset-management-to-the-next-level/:path*", "/resources/blogs/taking-industrial-asset-management-to-the-next-level/"],
  ["/the-role-of-collaboration-in-energy-innovation/:path*", "/resources/blogs/the-role-of-collaboration-in-energy-innovation/"],
  ["/the-future-of-hybrid-power-systems-in-renewable-energy/:path*", "/resources/blogs/the-future-of-hybrid-power-systems-in-renewable-energy/"],
  ["/why-predictive-maintenance-is-crucial-for-renewable-energy-assets/:path*", "/resources/blogs/why-predictive-maintenance-is-crucial-for-renewable-energy-assets/"],
  ["/innovations-in-renewable-energy/:path*", "/resources/blogs/innovations-in-renewable-energy/"],
  ["/transforming-infrastructure-with-advanced-tunnel-solutions/:path*", "/resources/blogs/transforming-infrastructure-with-advanced-tunnel-solutions/"],
  ["/floating-solar-power-plant/:path*", "/resources/blogs/floating-solar-power-plant/"],
  ["/scada-systems-transforming-renewable-energy-management/:path*", "/resources/blogs/scada-systems-transforming-renewable-energy-management/"],
  ["/the-future-of-water-treatment-in-india/:path*", "/resources/blogs/the-future-of-water-treatment-in-india/"],
  ["/renewable-energy-automation-powering-global-and-indias-future/:path*", "/resources/blogs/renewable-energy-automation-powering-global-and-indias-future/"],
  ["/renewable-energy-enhancing-efficiency-in-renewable-plant-monitoring-with-advanced-scada-systems/:path*", "/resources/blogs/renewable-energy-enhancing-efficiency-in-renewable-plant-monitoring-with-advanced-scada-systems/"],
  ["/solar-energy-innovative-applications-of-solar-energy-beyond-power-generation/:path*", "/resources/blogs/solar-energy-innovative-applications-of-solar-energy-beyond-power-generation/"],
  ["/transforming-farmers-lives-with-renewable-energy/:path*", "/resources/blogs/transforming-farmers-lives-with-renewable-energy/"],
  ["/the-crucial-role-of-project-department-in-driving-the-renewable-energy-revolution/:path*", "/resources/blogs/the-crucial-role-of-project-department-in-driving-the-renewable-energy-revolution/"],
  ["/the-crucial-role-of-sales-department-in-driving-the-renewable-energy-revolution/:path*", "/resources/blogs/the-crucial-role-of-sales-department-in-driving-the-renewable-energy-revolution/"],
  ["/the-crucial-role-of-the-marketing-department-in-driving-the-renewable-energy-revolution/:path*", "/resources/blogs/the-crucial-role-of-the-marketing-department-in-driving-the-renewable-energy-revolution/"],
  ["/the-emergence-of-renewable-energy-a-global-and-indian-perspective/:path*", "/resources/blogs/the-emergence-of-renewable-energy-a-global-and-indian-perspective/"],
  ["/the-crucial-role-of-procurement-department-in-driving-the-renewable-energy-revolution/:path*", "/resources/blogs/the-crucial-role-of-procurement-department-in-driving-the-renewable-energy-revolution/"],
];

const temporaryRedirects: [string, string][] = [
  ["/renewable-energy/:path*", "/solutions/"],
  ["/solar-solutions/:path*", "/solutions/"],
  ["/hybrid-solutions/:path*", "/solutions/"],
  ["/international-projects/:path*", "/solutions/"],
];

const nextConfig: NextConfig = {
  trailingSlash: true,
  images: { unoptimized: true },
  async redirects() {
    return [
      ...permanentRedirects.map(([source, destination]) => ({
        source,
        destination,
        permanent: true,
      })),
      ...temporaryRedirects.map(([source, destination]) => ({
        source,
        destination,
        permanent: false,
      })),
    ];
  },
  async headers() {
    return [
      {
        source: "/brochures/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex" }],
      },
      {
        source: "/case-studies/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex" }],
      },
    ];
  },
};

export default nextConfig;
