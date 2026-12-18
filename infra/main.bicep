// The game's hosting: one Static Web App on the Free plan, which costs nothing (100 GB/month of
// bandwidth, apps up to 250 MB). Nothing sits in front of it: no Front Door, no CDN beyond the
// app's own edge.
//
// It is invite-only, not public. `staticwebapp.config.json` at the repository root lets in only
// signed-in users holding the `player` role, and that role is given out by invitation
// (README → Hosting). `infra/deploy.sh` refuses to upload without that file.
//
//   az group create -n liminal-rg -l eastus2
//   az deployment group create -g liminal-rg -f infra/main.bicep

targetScope = 'resourceGroup'

@description('Name of the Static Web App. `infra/deploy.sh` reads its deployment token by this name.')
param name string = 'liminal'

// Static Web Apps runs in only these five regions. `westeurope`, the nearest, has refused new apps
// with `RequestDisallowedByAzure` (seen on this subscription in August 2026), so the default is
// `eastus2`. The region places only the unused functions backend: files are served from the edge.
@allowed(['westeurope', 'eastasia', 'centralus', 'eastus2', 'westus2'])
param location string = 'eastus2'

resource site 'Microsoft.Web/staticSites@2023-12-01' = {
  name: name
  location: location
  sku: {
    name: 'Free'
    tier: 'Free'
  }
  properties: {
    // Not linked to the repository: Azure would otherwise generate its own GitHub workflow. The
    // site is uploaded with the deployment token by `infra/deploy.sh`.
    provider: 'Custom'
    // No preview environments: each would be another copy of the site on a hostname of its own.
    stagingEnvironmentPolicy: 'Disabled'
    // Needed for the uploaded `staticwebapp.config.json`, which holds the invite-only rule.
    allowConfigFileUpdates: true
    enterpriseGradeCdnStatus: 'Disabled'
  }
}

@description('The site`s address, without a scheme. Also the `--domain` for invitations.')
output defaultHostName string = site.properties.defaultHostname

output name string = site.name
