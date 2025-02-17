# The Metapsy API 🚀

It is possible to access Metapsy databases and their metadata using the Metapsy
[API](https://en.wikipedia.org/wiki/API). The API allows access to all database versions, including versions in the past. For a similar functionality in an R
environment, see the [`metapsyData`](data.metapsy.org) package.


## Accessing the API

The API contains two HTTPS GET methods: `list_data` and `get_data`.

Via `list_data`, JSON object with all available databases can be accessed.

The `get_data` method returns all data and metadata included in a database. To use this method, specify the following two parameters:

-   `shorthand`: The database [shorthand](https://docs.metapsy.org/databases/#shorthand).
-   `version`: The database [version](https://docs.metapsy.org/release/#versioning). Set to `latest` if the latest version should be retrieved.


The API currently lives at [api.metapsy.org](api.metapsy.org). An example request would be `api.metapsy.org/v1/get_data?shorthand=template&version=latest`.

