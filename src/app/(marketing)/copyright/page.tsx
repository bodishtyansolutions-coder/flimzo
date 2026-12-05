import { Legal } from "@/components/legal";
import { COMPANY } from "@/lib/env";

export const metadata = { title: "Copyright and DMCA" };

export default function Copyright() {
  return (
    <Legal title="Copyright and DMCA">
      <p>{COMPANY.legalName} respects intellectual property and expects users to do the same. We respond to notices of alleged infringement that comply with the U.S. Digital Millennium Copyright Act (17 U.S.C. § 512).</p>
      <h2>Reporting infringement</h2>
      <p>If you believe material on Flimzo infringes your copyright, send our designated agent a notice that includes:</p>
      <ul>
        <li>your physical or electronic signature;</li>
        <li>a description of the copyrighted work you claim is infringed;</li>
        <li>the URL or other details that let us locate the material on Flimzo;</li>
        <li>your name, address, telephone number and email address;</li>
        <li>a statement that you have a good-faith belief that the use is not authorised by the owner, its agent or the law; and</li>
        <li>a statement, under penalty of perjury, that the information in your notice is accurate and that you are the owner or authorised to act for the owner.</li>
      </ul>
      <h2>Designated agent</h2>
      <p>
        Copyright Agent, {COMPANY.legalName}
        <br />
        {COMPANY.address.join(", ")}
        <br />
        <a href={`mailto:${COMPANY.legalEmail}`}>{COMPANY.legalEmail}</a>
      </p>
      <h2>Counter-notices</h2>
      <p>If your content was removed and you believe that was a mistake or misidentification, you may send a counter-notice with your signature, identification of the removed material and its former location, a statement under penalty of perjury that you believe it was removed by mistake, and your consent to the jurisdiction of the federal court for your district (or Santa Fe County, New Mexico, if you are outside the United States).</p>
      <h2>Repeat infringers</h2>
      <p>We terminate, in appropriate circumstances, the accounts of users who repeatedly infringe.</p>
      <h2>Piracy of Flimzo series</h2>
      <p>To report unauthorised copies of Flimzo originals elsewhere on the internet, email {COMPANY.legalEmail} with the links.</p>
    </Legal>
  );
}
