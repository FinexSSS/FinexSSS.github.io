/** The 3D models and recordings in the home page's street, with the credit their licences ask for. */
export type Credit = { use: string; title: string; author: string; href: string; licence: string; licenceHref: string };

const CC_BY = { licence: "CC BY 4.0", licenceHref: "https://creativecommons.org/licenses/by/4.0/" };
const SF_STANDARD = { licence: "Sketchfab Standard", licenceHref: "https://sketchfab.com/licenses" };
const MIT = { licence: "MIT", licenceHref: "https://github.com/microsoft/Microsoft-Rocketbox/blob/master/LICENSE.md" };
const CC0 = { licence: "CC0", licenceHref: "https://polyhaven.com/license" };
const CC_BY_3 = { licence: "CC BY 3.0", licenceHref: "https://creativecommons.org/licenses/by/3.0/" };
const PD_MARK = { licence: "Public Domain Mark", licenceHref: "https://creativecommons.org/publicdomain/mark/1.0/" };

export const credits: Credit[] = [
  { use: "the people and children on the street", title: "Microsoft Rocketbox avatars and animations", author: "Microsoft", href: "https://github.com/microsoft/Microsoft-Rocketbox", ...MIT },
  { use: "roads, walls, shutters, chairs, pots, tyres, night sky", title: "Poly Haven textures, models and HDRI", author: "Poly Haven", href: "https://polyhaven.com", ...CC0 },
  { use: "the rickshaw", title: "Rickshaw", author: "asrafullislamsiam", href: "https://sketchfab.com/3d-models/rickshaw-e9f24ba4a27a4072a6372ed9dc37dbba", ...CC_BY },
  { use: "the rickshaw puller", title: "opurbo", author: "Md tahin khan", href: "https://sketchfab.com/3d-models/opurbo-5ba59561bb7c435dbd83c75bb67e6013", ...CC_BY },
  { use: "the CNGs", title: "CNG", author: "asrafullislamsiam", href: "https://sketchfab.com/3d-models/cng-011baf8efab94b37988e16756951a2b1", ...CC_BY },
  { use: "the yellow lorry", title: "Ashok Leyland", author: "asrafullislamsiam", href: "https://sketchfab.com/3d-models/ashok-leyland-85acacc91d2442c785737ade35682689", ...CC_BY },
  { use: "the painted truck", title: "TATA 2515", author: "danieljorge435", href: "https://sketchfab.com/3d-models/tata-2515-be4e08a68a0441f8a41619c3abd73a3a", ...CC_BY },
  {
    use: "the cars",
    title: "2014 Toyota Corolla E180 EU (with interior)",
    author: "Armored Wave",
    href: "https://sketchfab.com/3d-models/2014-toyota-corolla-e180-eu-with-interior-36f95efb0585464cae43a25a3b3392e8",
    ...CC_BY,
  },
  { use: "the microbus", title: "2005 Toyota HiAce", author: "ActsOfDoge", href: "https://sketchfab.com/3d-models/2005-toyota-hiace-c8a13f7fa53e45a2b151339d402f3392", ...SF_STANDARD },
  { use: "the motorbike", title: "pulsar 135 ls", author: "e-restrepo1114", href: "https://sketchfab.com/3d-models/pulsar-135-ls-36d04d99171e4d59b540c25d8650dbd5", ...CC_BY },
  { use: "the electric poles", title: "Electric Pole", author: "Khoa Nguyen", href: "https://sketchfab.com/3d-models/electric-pole-862dec14911845679e3dd0298efbeec3", ...CC_BY },
  { use: "the roof tanks", title: "Overhead Water tank", author: "Pixel_Monster", href: "https://sketchfab.com/3d-models/overhead-water-tank-1745c92e50b441c6bf6588e11cdba538", ...CC_BY },
  { use: "the street dogs", title: "Animal Pack Vol.2 (Dog)", author: "Quaternius", href: "https://opengameart.org/content/animated-animales-low-poly", licence: "CC0", licenceHref: "https://creativecommons.org/publicdomain/zero/1.0/" },
  { use: "the street's sound", title: "dhaka victoria park (bus stand, Brook Hall Road)", author: "WallyRe, radio aporee", href: "https://archive.org/details/aporee_59104_67827", ...PD_MARK },
  { use: "voices at the busy shops", title: "walk along bangla bazar", author: "WallyRe, radio aporee", href: "https://archive.org/details/aporee_59106_67829", ...CC_BY_3 },
  {
    use: "the cha urn",
    title: "Vintage Copper Tea Boiler (Indian Style)",
    author: "PKPS2004",
    href: "https://sketchfab.com/3d-models/vintage-copper-tea-boiler-indian-style-93f52b0eba8a42aea3bba2c67be1bfdf",
    ...CC_BY,
  },
];
