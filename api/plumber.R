library(plumber)
library(jsonlite)
library(RCurl)
library(utils)
library(magrittr)
library(httr)


#* @get /list_data
list_data = function(){
  
  dataIndex = paste0(
    "https://raw.githubusercontent.com/metapsy-project/",
    "metapsyData/master/pkgdown/assets/data/data-index.csv"
  ) %>% RCurl::getURL() %>%
    read.csv(text = ., sep = ";") %>%
    {rownames(.) = .$shorthand; .[,-1]} %>%
    {.$url = paste0("docs.metapsy.org/databases/", .$url);
    .$shorthand = rownames(.);
    rownames(.) = NULL;
    .[c("shorthand", "url")]}

  return(dataIndex)
  
}




#* @get /get_data
get_data = function(shorthand,
                    version = "latest"){
  

  # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # #
  #                                                             #
  #   Get available shorthands                                  #
  #                                                             #
  # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # #
  
  dataIndex = paste0(
    "https://raw.githubusercontent.com/metapsy-project/",
    "metapsyData/master/pkgdown/assets/data/data-index.csv"
  ) %>% RCurl::getURL() %>%
    read.csv(text = ., sep = ";") %>%
    {rownames(.) = .$shorthand; .[,-1]}
  
  
  
  # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # #
  #                                                             #
  #   Retrieve Metadata for specified shorthand                 #
  #                                                             #
  # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # #
  
  metadata = paste0(
    "https://zenodo.org/api/deposit/depositions?",
    "access_token=Bounk4ySHPIYxrFMWN49jyenJZ1Uy6t",
    "Bhico7tuZ3iW6cp1hJ3m9FIY6HcvX&all_versions=1"
  ) %>% httr::GET() %>%
    {jsonlite::fromJSON(rawToChar(.[["content"]]))} %>%
    {.[.$conceptdoi == dataIndex[shorthand, "doi"],]}

  
  # Check version
  if (identical(version, "latest")){
    version = metadata$metadata$version[1]
  } 
  
  
  # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # #
  #                                                             #
  #   Download Data                                             #
  #                                                             #
  # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # #
  
  data = paste0(
    "https://raw.githubusercontent.com/metapsy-project/",
    dataIndex[shorthand, "repo"], "/", version, "/data.csv"
  ) %>% RCurl::getURL() %>%
    utils::read.csv(text = ., sep = ";") %>%
    {.[,1] = NULL;.}


  # Collect metadata
  metadata %>%
    {.[.$metadata$version == version,]} %>%
    with(.,{
      list(
        title = title, 
        version = metadata$version, 
        last.updated = modified %>% as.Date(),
        last.search = paste0("https://raw.githubusercontent.com/metapsy-project/",
                             dataIndex[shorthand, "repo"], "/", version,
                             "/metadata/last_search.txt") %>% RCurl::getURL() %>% as.Date(),
        database.doi = conceptdoi, 
        version.doi = doi, 
        repository.download.url = files[[1]]$links$download,
        github.repo.url = metadata$related_identifiers[[1]]$identifier,
        documentation.url = paste0("https://docs.metapsy.org/databases/",
                                   dataIndex[shorthand, "url"], "/"),
        license = metadata$license,
        variable.description = 
          paste0("https://raw.githubusercontent.com/metapsy-project/",
                 dataIndex[shorthand, "repo"], "/", version,
                 "/metadata/variable_description.json") %>%
          RCurl::getURL() %>%
          jsonlite::fromJSON())
    }) -> metadataList
  
  metapsyDatabase = list(data = data,
                         metadata = metadataList)
  
  # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # #
  #                                                             #
  #   Return                                                    #
  #                                                             #
  # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # #

  return(metapsyDatabase)
  
}



#* @get /test

test = function(){
  
}



