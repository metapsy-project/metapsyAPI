# DEPLOYMENT SCRIPT
drop = analogsea::droplets()$`metapsy-api`
plumberDeploy::do_deploy_api(
  drop, "v1", "./api/", 8001, docs = TRUE,
  keyfile = "/Users/mathiasharrer/.ssh/id_rsa",
  overwrite = TRUE)


# SSH keys
# ssh -i ~/.ssh/id_rsa root@64.225.88.193

# Test the API
# https://64.225.88.193/v1/__docs__/
# http://64.225.88.193/api/list_data
# http://64.225.88.193/api/get_data?shorthand=depression-inpatients&version=latest


# http://143.198.96.59/api/get_data?shorthand=depression-inpatients&version=latest