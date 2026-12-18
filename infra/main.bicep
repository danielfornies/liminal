// The game's hosting: one Static Web App on the Free plan, which costs nothing (100 GB/month of
// bandwidth, apps up to 250 MB). Nothing sits in front of it: no Front Door, no CDN beyond the
// app's own edge.
//
// The music lives apart from the code, in a private blob container (`music`) in a storage account
// of its own, since the recordings are not in the repository. Nothing in it can be read anonymously:
// the deploy workflow downloads it with a read-only key (README → Hosting) and builds it into the site,
// where it is as public as the game. It holds ~150 MB, cents a month.
//
// Anyone with the link can play, but `staticwebapp.config.json` at the repository root marks every
// file `noindex`, keeping the site out of search engines (README → Hosting).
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
    // Needed for the uploaded `staticwebapp.config.json`, which holds the noindex header.
    allowConfigFileUpdates: true
    enterpriseGradeCdnStatus: 'Disabled'
  }
}

// The storage account name is global across Azure, so it takes a suffix unique to this resource group.
@description('Name of the storage account holding the music. `infra/upload-music.sh` finds it by its tag.')
param musicStorageName string = 'liminal${uniqueString(resourceGroup().id)}'

resource musicStorage 'Microsoft.Storage/storageAccounts@2023-05-01' = {
  name: musicStorageName
  // Storage is not limited to the Static Web Apps regions; it sits with the rest of the group.
  location: resourceGroup().location
  tags: { purpose: 'liminal-music' }
  kind: 'StorageV2'
  sku: { name: 'Standard_LRS' }
  properties: {
    accessTier: 'Hot'
    allowBlobPublicAccess: false
    // The deploy key is a SAS signed with the account key, under a revocable stored access policy.
    allowSharedKeyAccess: true
    minimumTlsVersion: 'TLS1_2'
    supportsHttpsTrafficOnly: true
  }
}

resource musicBlobs 'Microsoft.Storage/storageAccounts/blobServices@2023-05-01' = {
  parent: musicStorage
  name: 'default'
}

resource musicContainer 'Microsoft.Storage/storageAccounts/blobServices/containers@2023-05-01' = {
  parent: musicBlobs
  name: 'music'
  properties: { publicAccess: 'None' }
}

@description('The site`s address, without a scheme.')
output defaultHostName string = site.properties.defaultHostname

output name string = site.name

output musicStorageName string = musicStorage.name
