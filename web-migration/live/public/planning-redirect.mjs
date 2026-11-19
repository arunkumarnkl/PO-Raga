const query=new URLSearchParams(location.search);
query.set("workspace","planning");
location.replace("/?"+query.toString());
