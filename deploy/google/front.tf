# The front door of the real site: its own address, its certificate, and a store in many cities for what
# never changes. The test site has none of it and is reached at the address that Google makes.

locals {
  # Google says here who asks, and overwrites what a visitor may have written there.
  caller_header = "x-caller"

  # Whoever leaves out the "www." arrives too, and is sent on.
  domains = local.is_real ? [var.domain, trimprefix(var.domain, "www.")] : []
  front   = local.is_real ? 1 : 0
}

resource "google_compute_global_address" "front" {
  for_each   = toset(local.is_real ? ["IPV4", "IPV6"] : [])
  name       = "site-${lower(each.key)}"
  ip_version = each.key
}

# The pages.
resource "google_compute_region_network_endpoint_group" "site" {
  count                 = local.front
  name                  = "site"
  region                = local.region
  network_endpoint_type = "SERVERLESS"
  cloud_run {
    service = google_cloud_run_v2_service.site.name
  }
}

resource "google_compute_backend_service" "site" {
  count                  = local.front
  name                   = "site"
  load_balancing_scheme  = "EXTERNAL_MANAGED"
  protocol               = "HTTPS"
  custom_request_headers = ["${local.caller_header}:{client_ip_address}"]
  backend {
    group = google_compute_region_network_endpoint_group.site[0].id
  }
}

# The scripts, styles and fonts of every version, and the photographs and films of our own pages. Everybody
# may open them by name, and nobody gets a list of them. Nothing that a member has sent comes here.
resource "google_storage_bucket" "public" {
  count                       = local.front
  name                        = "${var.project}-public"
  location                    = local.region
  uniform_bucket_level_access = true
  public_access_prevention    = "inherited"
}

resource "google_storage_bucket_iam_member" "public" {
  count  = local.front
  bucket = google_storage_bucket.public[0].name
  role   = "roles/storage.legacyObjectReader"
  member = "allUsers"
}

resource "google_compute_backend_bucket" "public" {
  count                   = local.front
  name                    = "public"
  bucket_name             = google_storage_bucket.public[0].name
  compression_mode        = "AUTOMATIC"
  custom_response_headers = ["x-content-type-options: nosniff"]
  enable_cdn              = true
  cdn_policy {
    # Each file says for how long it may be kept.
    cache_mode = "USE_ORIGIN_HEADERS"
  }
}

resource "google_compute_url_map" "site" {
  count = local.front
  name  = "site"

  # Every other name leads to the right one.
  default_url_redirect {
    host_redirect          = var.domain
    https_redirect         = true
    redirect_response_code = "MOVED_PERMANENTLY_DEFAULT"
    strip_query            = false
  }

  host_rule {
    hosts        = [var.domain]
    path_matcher = "site"
  }
  path_matcher {
    name            = "site"
    default_service = google_compute_backend_service.site[0].id
    path_rule {
      paths   = ["/_next/static/*", "/images/*"]
      service = google_compute_backend_bucket.public[0].id
    }
  }
}

resource "google_compute_url_map" "unencrypted" {
  count = local.front
  name  = "unencrypted"
  default_url_redirect {
    https_redirect         = true
    redirect_response_code = "MOVED_PERMANENTLY_DEFAULT"
    strip_query            = false
  }
}

# Google makes the certificate and renews it. It asks the name service for a sign that the name is ours, so
# the certificate can be ready before the first visitor is sent here.
resource "google_certificate_manager_dns_authorization" "site" {
  for_each = toset(local.domains)
  name     = replace(each.key, ".", "-")
  domain   = each.key
}

resource "google_certificate_manager_certificate" "site" {
  count = local.front
  name  = "site"
  managed {
    domains            = local.domains
    dns_authorizations = [for name in local.domains : google_certificate_manager_dns_authorization.site[name].id]
  }
}

resource "google_certificate_manager_certificate_map" "site" {
  count = local.front
  name  = "site"
}

resource "google_certificate_manager_certificate_map_entry" "site" {
  count        = local.front
  name         = "site"
  map          = google_certificate_manager_certificate_map.site[0].name
  certificates = [google_certificate_manager_certificate.site[0].id]
  matcher      = "PRIMARY"
}

resource "google_compute_ssl_policy" "site" {
  count           = local.front
  name            = "site"
  profile         = "MODERN"
  min_tls_version = "TLS_1_2"
}

resource "google_compute_target_https_proxy" "site" {
  count           = local.front
  name            = "site"
  url_map         = google_compute_url_map.site[0].id
  certificate_map = "//certificatemanager.googleapis.com/${google_certificate_manager_certificate_map.site[0].id}"
  ssl_policy      = google_compute_ssl_policy.site[0].id
}

resource "google_compute_target_http_proxy" "unencrypted" {
  count   = local.front
  name    = "unencrypted"
  url_map = google_compute_url_map.unencrypted[0].id
}

resource "google_compute_global_forwarding_rule" "site" {
  for_each              = google_compute_global_address.front
  name                  = "site-${lower(each.key)}"
  load_balancing_scheme = "EXTERNAL_MANAGED"
  ip_address            = each.value.id
  port_range            = "443"
  target                = google_compute_target_https_proxy.site[0].id
}

resource "google_compute_global_forwarding_rule" "unencrypted" {
  for_each              = google_compute_global_address.front
  name                  = "unencrypted-${lower(each.key)}"
  load_balancing_scheme = "EXTERNAL_MANAGED"
  ip_address            = each.value.id
  port_range            = "80"
  target                = google_compute_target_http_proxy.unencrypted[0].id
}

output "proofs" {
  description = "Tell these to the name service first. Google makes the certificate once it sees them."
  value = [
    for proof in google_certificate_manager_dns_authorization.site :
    join(" ", [
      proof.dns_resource_record[0].name,
      proof.dns_resource_record[0].type,
      proof.dns_resource_record[0].data,
    ])
  ]
}

output "names" {
  description = "Tell these to the name service on the day when visitors shall come here."
  value = flatten([
    for name in local.domains : [
      "${name}. A ${google_compute_global_address.front["IPV4"].address}",
      "${name}. AAAA ${google_compute_global_address.front["IPV6"].address}",
    ]
  ])
}
