#* @apiTitle Metapsy API
#* @apiDescription 
#* <img src="https://www.metapsy.org/assets/api-logo.png" width="150px" align="right">
#* <p>
#*   It is possible to access Metapsy databases and their metadata using the 
#* <strong>Metapsy REST API</strong>. The API allows access to all database versions, 
#* including versions in the past.
#* </p>
#*   
#*   <p>
#*   For a similar functionality in an R environment, see the 
#* <a href="https://data.metapsy.org" target="_blank">metapsyData</a> package.
#* </p>
#* <a href="#operations-tag-default" target="_blank">
#* <button>↓ Go to Request Builder 🔧</button>
#* </a>
#*   
#*   <hr>
#*   
#*   <h3>Accessing the API</h3>
#*   
#*   <p>The API contains <strong>two HTTPS GET methods</strong>: <code>list_data</code> and <code>get_data</code>.</p>
#*   
#*   <h3> <code>list_data</code></h3>
#*   <p>This endpoint returns a <strong>JSON object</strong> with all available databases.</p>
#*   
#*   <h3> <code>get_data</code></h3>
#*   <p>This endpoint returns all data and metadata included in a specific database.</p>
#*   <p>To use this method, specify the following <strong>parameters</strong>:</p>
#*   
#*   <ul>
#*   <li><strong><code>shorthand</code></strong>: The database 
#* <a href="https://docs.metapsy.org/databases/#shorthand" target="_blank">shorthand</a>.
#* </li>
#*   <li><strong><code>version</code></strong>: The database 
#* <a href="https://docs.metapsy.org/release/#versioning" target="_blank">version</a>. 
#* Set to <code>"latest"</code> if you want the most recent version.
#* </li>
#*   </ul>
#*   
#*   <hr>
#*   
#*   <h3>API Base URL</h3>
#*   <p>The API is hosted at:  
#*   <a href="https://api.metapsy.org" target="_blank">api.metapsy.org</a>
#*   </p>
#*   
#*   <h3>📌 Example Request</h3>
#*   <p>To fetch the latest version of the <strong>"template"</strong> database:</p>
#*   
#*   <pre><code>https://api.metapsy.org/v1/get_data?shorthand=template&version=latest</code></pre>
#* @apiLicense list(name = "MIT License", url = "https://opensource.org/license/mit")
#* @apiVersion v1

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
    "Bhico7tuZ3iW6cp1hJ3m9FIY6HcvX&all_versions=1&size=10000"
  ) %>% httr::GET() %>%
    {jsonlite::fromJSON(rawToChar(.[["content"]]))} %>%
    {.[.$conceptdoi == dataIndex[shorthand, "doi"],]}
  
  # Check version
  if (identical(version, "latest")){
    version = metadata$metadata$version %>% {.[!is.na(.)]} %>% {.[1]}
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
    {.[.$metadata$version == version & !is.na(.$metadata$version),]} %>%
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
        license = metadata$license)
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





