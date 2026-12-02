import { Chrome, Download } from "lucide-react";
import { Card, LinkButton, Logo, Pill, Title } from "./ui";

export function ExtensionInstall() {
  return (
    <div className="page">
      <header className="row spread wrap">
        <Logo />
        <LinkButton to="/" secondary>
          Product home
        </LinkButton>
      </header>
      <Card className="welcome">
        <Pill>Chrome companion</Pill>
        <Title
          title="Start a campaign from Chrome"
          sub="Save a draft and a reminder from the toolbar or side panel. Open the draft in GroupPilot when you’re ready to add media and build a campaign."
        />
        <div className="actions">
          <a className="button" href="/grouppilot-companion.zip" download>
            <Download size={17} /> Download Chrome companion
          </a>
          <LinkButton to="/app/browser-automation" secondary>
            Open dashboard
          </LinkButton>
        </div>
      </Card>
      <div className="grid two">
        <Card>
          <Chrome size={22} />
          <h2>Install in Chrome</h2>
          <ol>
            <li>Unzip the download.</li>
            <li>
              Open <code>chrome://extensions</code> and enable Developer mode.
            </li>
            <li>
              Click <strong>Load unpacked</strong> and select the extracted
              folder that contains <code>manifest.json</code>.
            </li>
            <li>
              Pin GroupPilot in Chrome. Open the toolbar popup to write a draft
              or launch the side panel.
            </li>
          </ol>
        </Card>
        <Card>
          <h2>Prepare a live campaign</h2>
          <p>
            Enter a caption and direct Facebook group URLs in the companion.
            Choose <strong>Open draft in GroupPilot</strong>, then review the
            transfer and load it into your workspace.
          </p>
          <p>
            For live groups, review and publish each post in Facebook. Use the
            sandbox for an end-to-end automated submission demo.
          </p>
        </Card>
      </div>
      <Card>
        <h2>Reminders and browser permissions</h2>
        <p>
          Storage saves the draft locally. Alarms mark reminders due while
          Chrome is available. Side panel permission lets you keep the composer
          open alongside a web page.
        </p>
      </Card>
    </div>
  );
}
